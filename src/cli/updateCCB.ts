/**
 * `claudex update` — Check and install the latest version of @eanfs/claudex.
 *
 * Installation source is derived from the invoked package path, not from the
 * runtime. An npm-installed package may intentionally use a Bun shebang.
 */
import chalk from 'chalk'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { isInBundledMode } from '../utils/bundledMode.js'
import { logForDebugging } from '../utils/debug.js'
import { distRoot } from '../utils/distRoot.js'
import { gracefulShutdown } from '../utils/gracefulShutdown.js'
import { writeToStdout } from '../utils/process.js'
import {
  classifyInstallationSource,
  findPackageRoot,
  type InstallationSource,
} from './updateInstallSource.js'

const PACKAGE_NAME = '@eanfs/claudex'

function readPackageVersion(packageRoot: string | null): string | null {
  if (!packageRoot) return null
  try {
    const pkgPath = join(packageRoot, 'package.json')
    if (existsSync(pkgPath)) {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as {
        version?: unknown
      }
      if (typeof pkg.version === 'string') return pkg.version
    }
  } catch {
    // The caller decides whether a missing version is fatal.
  }
  return null
}

function getCurrentVersion(packageRoot: string | null): string {
  const installedVersion = readPackageVersion(packageRoot)
  if (installedVersion) return installedVersion

  const distVersion = readPackageVersion(join(distRoot, '..'))
  if (distVersion) return distVersion

  return MACRO.VERSION
}

function isCommandAvailable(cmd: string): boolean {
  try {
    execFileSync(cmd, ['--version'], {
      stdio: 'ignore',
      timeout: 5_000,
    })
    return true
  } catch {
    return false
  }
}

function getInstallationSource(): InstallationSource {
  const invokedPath = process.argv[1] || process.execPath || ''
  const packageRoot = findPackageRoot(invokedPath)
  return classifyInstallationSource({
    bundled: isInBundledMode(),
    invokedPath,
    packageRoot,
    homeDir: homedir(),
    bunInstallDir: process.env.BUN_INSTALL,
  })
}

/**
 * Get the latest version from npm registry.
 */
async function getLatestVersion(): Promise<string | null> {
  try {
    const response = await fetch(
      'https://registry.npmjs.org/@eanfs%2fclaudex/latest',
      { signal: AbortSignal.timeout(10_000) },
    )
    if (!response.ok) {
      logForDebugging(`npm registry request failed: HTTP ${response.status}`)
      return null
    }
    const metadata = (await response.json()) as { version?: unknown }
    return typeof metadata.version === 'string' ? metadata.version : null
  } catch (error) {
    logForDebugging(`npm registry request failed: ${String(error)}`)
    return null
  }
}

/**
 * Compare two semver strings. Returns true if a >= b.
 */
function gte(a: string, b: string): boolean {
  const parseVer = (v: string) => v.replace(/^\D/, '').split('.').map(Number)
  const pa = parseVer(a)
  const pb = parseVer(b)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) > (pb[i] ?? 0)) return true
    if ((pa[i] ?? 0) < (pb[i] ?? 0)) return false
  }
  return true
}

export async function updateCCB(): Promise<void> {
  const installation = getInstallationSource()
  const currentVersion = getCurrentVersion(installation.packageRoot)
  writeToStdout(`Current version: ${currentVersion}\n`)

  if (installation.kind === 'standalone') {
    process.stderr.write(
      chalk.yellow(
        'Standalone claudex executables cannot be safely self-updated.',
      ) + '\n',
    )
    process.stderr.write(
      `Replace this binary explicitly: ${installation.invokedPath}\n`,
    )
    await gracefulShutdown(1)
    return
  }

  if (
    installation.kind === 'unknown' ||
    !installation.packageRoot ||
    !installation.managerRoot
  ) {
    process.stderr.write(
      chalk.red('Unable to determine the active claudex installation source.') +
        '\n',
    )
    process.stderr.write(`Invoked path: ${installation.invokedPath}\n`)
    process.stderr.write(
      'Reinstall explicitly with npm or Bun before using automatic updates.\n',
    )
    await gracefulShutdown(1)
    return
  }

  const pkgManager = installation.kind
  if (pkgManager === 'bun' && !isCommandAvailable('bun')) {
    process.stderr.write(
      chalk.red('Bun is required to update this installation.') + '\n',
    )
    await gracefulShutdown(1)
    return
  }

  writeToStdout(`Package manager: ${pkgManager}\n`)
  writeToStdout(`Package root: ${installation.packageRoot}\n`)
  writeToStdout('Checking for updates...\n')

  // Get latest version
  const latestVersion = await getLatestVersion()
  if (!latestVersion) {
    process.stderr.write(chalk.red('Failed to check for updates') + '\n')
    process.stderr.write('Unable to fetch latest version from npm registry.\n')
    await gracefulShutdown(1)
    return
  }

  // Already up to date?
  if (latestVersion === currentVersion || gte(currentVersion, latestVersion)) {
    writeToStdout(
      chalk.green(`claudex is up to date (${currentVersion})`) + '\n',
    )
    await gracefulShutdown(0)
    return
  }

  writeToStdout(
    `New version available: ${latestVersion} (current: ${currentVersion})\n`,
  )
  writeToStdout(`Installing update via ${pkgManager}...\n`)

  try {
    if (pkgManager === 'bun') {
      execFileSync('bun', ['install', '-g', `${PACKAGE_NAME}@latest`], {
        stdio: 'inherit',
        cwd: homedir(),
        timeout: 120_000,
        env: {
          ...process.env,
          BUN_INSTALL: installation.managerRoot,
        },
      })
    } else {
      execFileSync(
        'npm',
        [
          'install',
          '-g',
          '--prefix',
          installation.managerRoot,
          '--prefer-online',
          `${PACKAGE_NAME}@latest`,
        ],
        {
          stdio: 'inherit',
          cwd: homedir(),
          timeout: 120_000,
        },
      )
    }

    const installedVersion = readPackageVersion(installation.packageRoot)
    if (installedVersion !== latestVersion) {
      throw new Error(
        `Active installation at ${installation.packageRoot} is still ${
          installedVersion ?? 'unknown'
        }; expected ${latestVersion}. Check PATH and global package prefixes.`,
      )
    }

    writeToStdout(
      chalk.green(
        `Successfully updated from ${currentVersion} to ${latestVersion}`,
      ) + '\n',
    )
  } catch (error) {
    process.stderr.write(chalk.red('Update failed') + '\n')
    process.stderr.write(`${error}\n`)
    process.stderr.write('\n')
    process.stderr.write('Try manually updating with:\n')
    if (pkgManager === 'bun') {
      process.stderr.write(
        chalk.bold(`  bun install -g ${PACKAGE_NAME}@latest`) + '\n',
      )
    } else {
      process.stderr.write(
        chalk.bold(`  npm install -g ${PACKAGE_NAME}@latest`) + '\n',
      )
    }
    await gracefulShutdown(1)
  }

  await gracefulShutdown(0)
}

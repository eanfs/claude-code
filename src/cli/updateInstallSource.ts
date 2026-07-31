import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const PACKAGE_NAME = '@eanfs/claudex'
const PACKAGE_PATH_SUFFIX = '/node_modules/@eanfs/claudex'
const NPM_PACKAGE_PATH_SUFFIX = `/lib${PACKAGE_PATH_SUFFIX}`
const BUN_PACKAGE_PATH_SUFFIX = `/install/global${PACKAGE_PATH_SUFFIX}`

export type InstallationSourceKind = 'npm' | 'bun' | 'standalone' | 'unknown'

export type InstallationSource = {
  kind: InstallationSourceKind
  invokedPath: string
  packageRoot: string | null
  managerRoot: string | null
}

function normalizePath(path: string): string {
  const slashPath = path.replaceAll('\\', '/')
  const absolutePath = /^[A-Za-z]:\//.test(slashPath)
    ? slashPath
    : resolve(path).replaceAll('\\', '/')
  return absolutePath.replace(/\/+$/, '')
}

export function classifyInstallationSource({
  bundled,
  invokedPath,
  packageRoot,
  homeDir,
  bunInstallDir,
}: {
  bundled: boolean
  invokedPath: string
  packageRoot: string | null
  homeDir: string
  bunInstallDir?: string
}): InstallationSource {
  if (bundled) {
    return {
      kind: 'standalone',
      invokedPath,
      packageRoot: null,
      managerRoot: null,
    }
  }

  if (!packageRoot) {
    return {
      kind: 'unknown',
      invokedPath,
      packageRoot: null,
      managerRoot: null,
    }
  }

  const normalizedRoot = normalizePath(packageRoot)
  const bunRoot = normalizePath(
    join(
      bunInstallDir ?? join(homeDir, '.bun'),
      'install',
      'global',
      'node_modules',
      ...PACKAGE_NAME.split('/'),
    ),
  )

  if (
    normalizedRoot === bunRoot ||
    normalizedRoot.endsWith(BUN_PACKAGE_PATH_SUFFIX)
  ) {
    return {
      kind: 'bun',
      invokedPath,
      packageRoot,
      managerRoot: normalizedRoot.slice(0, -BUN_PACKAGE_PATH_SUFFIX.length),
    }
  }

  if (normalizedRoot.endsWith(PACKAGE_PATH_SUFFIX)) {
    const suffix = normalizedRoot.endsWith(NPM_PACKAGE_PATH_SUFFIX)
      ? NPM_PACKAGE_PATH_SUFFIX
      : PACKAGE_PATH_SUFFIX
    return {
      kind: 'npm',
      invokedPath,
      packageRoot,
      managerRoot: normalizedRoot.slice(0, -suffix.length),
    }
  }

  return {
    kind: 'unknown',
    invokedPath,
    packageRoot,
    managerRoot: null,
  }
}

export function findPackageRoot(invokedPath: string): string | null {
  if (!invokedPath) return null

  let resolvedPath = resolve(invokedPath)
  try {
    resolvedPath = realpathSync(resolvedPath)
  } catch {
    // Keep the unresolved path so callers receive an "unknown" source.
  }

  let current = dirname(resolvedPath)
  for (let depth = 0; depth < 8; depth++) {
    const packagePath = join(current, 'package.json')
    if (existsSync(packagePath)) {
      try {
        const pkg = JSON.parse(readFileSync(packagePath, 'utf8')) as {
          name?: unknown
        }
        if (pkg.name === PACKAGE_NAME) return current
      } catch {
        // Continue walking in case an ancestor is the package root.
      }
    }

    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }

  return null
}

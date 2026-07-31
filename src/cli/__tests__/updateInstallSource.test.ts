import { describe, expect, test } from 'bun:test'
import { classifyInstallationSource } from '../updateInstallSource'

const homeDir = '/Users/alice'

describe('classifyInstallationSource', () => {
  test('classifies an npm package using Bun as npm-installed', () => {
    const packageRoot =
      '/Users/alice/.nvm/versions/node/v24/lib/node_modules/@eanfs/claudex'

    expect(
      classifyInstallationSource({
        bundled: false,
        invokedPath: `${packageRoot}/dist/cli-bun.js`,
        packageRoot,
        homeDir,
      }),
    ).toMatchObject({
      kind: 'npm',
      managerRoot: '/Users/alice/.nvm/versions/node/v24',
    })
  })

  test('classifies Bun global package by its package directory', () => {
    const packageRoot =
      '/Users/alice/.bun/install/global/node_modules/@eanfs/claudex'

    expect(
      classifyInstallationSource({
        bundled: false,
        invokedPath: `${packageRoot}/dist/cli-bun.js`,
        packageRoot,
        homeDir,
      }),
    ).toMatchObject({
      kind: 'bun',
      managerRoot: '/Users/alice/.bun',
    })
  })

  test('classifies a custom Bun global package without BUN_INSTALL', () => {
    const packageRoot =
      '/opt/company-bun/install/global/node_modules/@eanfs/claudex'

    expect(
      classifyInstallationSource({
        bundled: false,
        invokedPath: `${packageRoot}/dist/cli-bun.js`,
        packageRoot,
        homeDir,
      }),
    ).toMatchObject({
      kind: 'bun',
      managerRoot: '/opt/company-bun',
    })
  })

  test('derives a Windows npm prefix from the active package root', () => {
    const packageRoot =
      'C:\\Users\\Alice\\AppData\\Roaming\\npm\\node_modules\\@eanfs\\claudex'

    expect(
      classifyInstallationSource({
        bundled: false,
        invokedPath: `${packageRoot}\\dist\\cli-bun.js`,
        packageRoot,
        homeDir: 'C:\\Users\\Alice',
      }),
    ).toMatchObject({
      kind: 'npm',
      managerRoot: 'C:/Users/Alice/AppData/Roaming/npm',
    })
  })

  test('classifies a compiled binary as standalone', () => {
    expect(
      classifyInstallationSource({
        bundled: true,
        invokedPath: '/Users/alice/.local/bin/claudex',
        packageRoot: null,
        homeDir,
      }).kind,
    ).toBe('standalone')
  })

  test('does not treat a development checkout as a global install', () => {
    const packageRoot = '/Users/alice/src/claude-code'

    expect(
      classifyInstallationSource({
        bundled: false,
        invokedPath: `${packageRoot}/src/entrypoints/cli.tsx`,
        packageRoot,
        homeDir,
      }).kind,
    ).toBe('unknown')
  })
})

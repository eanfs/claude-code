import { describe, expect, test } from 'bun:test'
import { isBundledBunRuntime } from '../bundledMode'

describe('isBundledBunRuntime', () => {
  test('detects compiled executables without embedded assets', () => {
    expect(
      isBundledBunRuntime({
        main: '/$bunfs/root/claudex',
        embeddedFiles: [],
      }),
    ).toBe(true)
  })

  test('detects compiled executables with embedded assets', () => {
    expect(
      isBundledBunRuntime({
        main: '/usr/local/bin/claudex',
        embeddedFiles: [{}],
      }),
    ).toBe(true)
  })

  test('does not classify a regular Bun script as bundled', () => {
    expect(
      isBundledBunRuntime({
        main: '/workspace/src/entrypoints/cli.tsx',
        embeddedFiles: [],
      }),
    ).toBe(false)
  })

  test('handles a missing Bun runtime', () => {
    expect(isBundledBunRuntime(undefined)).toBe(false)
  })
})

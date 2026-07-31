/**
 * Detects if the current runtime is Bun.
 * Returns true when:
 * - Running a JS file via the `bun` command
 * - Running a Bun-compiled standalone executable
 */
export function isRunningWithBun(): boolean {
  // https://bun.com/guides/util/detect-bun
  return process.versions.bun !== undefined
}

/**
 * Detects if running as a Bun-compiled standalone executable.
 *
 * Bun.embeddedFiles only contains explicitly embedded assets, so it can be
 * empty for a perfectly valid single-file executable. Bun.main points into
 * the virtual $bunfs filesystem for every compiled executable and is therefore
 * the primary signal. The embedded-files check remains as a compatibility
 * fallback for older Bun releases.
 */
export function isBundledBunRuntime(
  runtime:
    | {
        main?: string
        embeddedFiles?: readonly unknown[]
      }
    | undefined,
): boolean {
  return (
    runtime !== undefined &&
    (runtime.main?.includes('$bunfs') === true ||
      (Array.isArray(runtime.embeddedFiles) &&
        runtime.embeddedFiles.length > 0))
  )
}

export function isInBundledMode(): boolean {
  return isBundledBunRuntime(typeof Bun === 'undefined' ? undefined : Bun)
}

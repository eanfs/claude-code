#!/usr/bin/env bun

import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { DEFAULT_BUILD_FEATURES, getMacroDefines } from './defines.ts'

const args = process.argv.slice(2).filter(arg => arg !== '--')

function readOption(name: string): string | undefined {
  const equalsPrefix = `${name}=`
  const equalsValue = args.find(arg => arg.startsWith(equalsPrefix))
  if (equalsValue) {
    return equalsValue.slice(equalsPrefix.length)
  }

  const index = args.indexOf(name)
  if (index === -1) {
    return undefined
  }

  const value = args[index + 1]
  if (!value || value.startsWith('--')) {
    throw new Error(`${name} requires a value`)
  }
  return value
}

const target = readOption('--target')
if (
  target &&
  !/^bun-(darwin|linux|windows)-(x64|arm64|aarch64)(-[a-z0-9]+)*$/.test(target)
) {
  throw new Error(
    `Invalid target "${target}". Expected a Bun compile target such as bun-linux-x64.`,
  )
}

const targetIsWindows = target
  ? target.startsWith('bun-windows-')
  : process.platform === 'win32'
const defaultName = targetIsWindows ? 'claudex.exe' : 'claudex'
const outfile = resolve(readOption('--outfile') ?? `dist/${defaultName}`)
const envFeatures = Object.keys(process.env)
  .filter(key => key.startsWith('FEATURE_'))
  .map(key => key.slice('FEATURE_'.length))
const unsupportedStandaloneFeatures = new Set(['VOICE_MODE'])
const features = [
  ...new Set([...DEFAULT_BUILD_FEATURES, ...envFeatures]),
].filter(feature => !unsupportedStandaloneFeatures.has(feature))

await mkdir(dirname(outfile), { recursive: true })

console.log(`Building claudex${target ? ` for ${target}` : ''} -> ${outfile}`)

const result = await Bun.build({
  entrypoints: ['src/entrypoints/cli.tsx'],
  target: 'bun',
  compile: {
    ...(target ? { target: target as Bun.Build.CompileTarget } : {}),
    outfile,
  },
  define: {
    ...getMacroDefines(),
    'process.env.NODE_ENV': JSON.stringify('production'),
    'process.env.EMBEDDED_SEARCH_TOOLS': JSON.stringify('0'),
  },
  features,
  minify: true,
})

if (!result.success) {
  console.error('claudex build failed:')
  for (const log of result.logs) {
    console.error(log)
  }
  process.exit(1)
}

console.log(`Built standalone executable: ${outfile}`)

#!/usr/bin/env bun

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
  name?: unknown
  version?: unknown
}

if (pkg.name !== '@eanfs/claudex' || typeof pkg.version !== 'string') {
  throw new Error('package.json must define @eanfs/claudex with a version')
}

const requestedVersion = (process.env.RELEASE_VERSION ?? '')
  .replace(/^refs\/tags\//, '')
  .replace(/^v/, '')

if (requestedVersion && requestedVersion !== pkg.version) {
  throw new Error(
    `Release version ${requestedVersion} does not match package.json ${pkg.version}`,
  )
}

const status = execFileSync(
  'git',
  ['status', '--porcelain', '--untracked-files=all'],
  { encoding: 'utf8' },
).trim()

if (status) {
  throw new Error(
    `Release requires a clean Git worktree. Commit or remove:\n${status}`,
  )
}

const expectedTag = `v${pkg.version}`
const tagsAtHead = execFileSync('git', ['tag', '--points-at', 'HEAD'], {
  encoding: 'utf8',
})
  .split(/\r?\n/)
  .filter(Boolean)

if (!tagsAtHead.includes(expectedTag)) {
  throw new Error(
    `Release commit must be tagged ${expectedTag}; tags at HEAD: ${
      tagsAtHead.join(', ') || 'none'
    }`,
  )
}

const head = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim()
const remoteTagOutput = execFileSync(
  'git',
  [
    'ls-remote',
    '--tags',
    'origin',
    `refs/tags/${expectedTag}`,
    `refs/tags/${expectedTag}^{}`,
  ],
  { encoding: 'utf8' },
).trim()
const remoteTagLines = remoteTagOutput.split(/\r?\n/).filter(Boolean)
const dereferencedTag = remoteTagLines.find(line => line.endsWith('^{}'))
const remoteTarget = (dereferencedTag ?? remoteTagLines[0])
  ?.split(/\s+/)[0]
  ?.trim()

if (remoteTarget !== head) {
  throw new Error(
    `Push commit and ${expectedTag} to origin before publishing; origin points to ${
      remoteTarget || 'nothing'
    }, HEAD is ${head}`,
  )
}

console.log(
  `${pkg.name}@${pkg.version} release source verified at origin/${expectedTag}`,
)

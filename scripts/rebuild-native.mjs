import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const electronBinary = require('electron')

if (typeof electronBinary !== 'string') {
  console.error('[rebuild] Electron binary path is unavailable')
  process.exit(1)
}

const electronRebuildCli = resolve(root, 'node_modules/@electron/rebuild/lib/cli.js')

console.log('[rebuild] Attempting a source rebuild for Electron...')

const rebuildResult = spawnSync(
  process.execPath,
  [electronRebuildCli, '-f', '-w', 'better-sqlite3'],
  {
    cwd: root,
    stdio: 'inherit',
    env: process.env
  }
)

if (rebuildResult.error !== undefined) {
  console.error('[rebuild] Unable to start @electron/rebuild', rebuildResult.error)
}

if (rebuildResult.status === 0) {
  console.log('[rebuild] better-sqlite3 rebuilt from source for Electron.')
  process.exit(0)
}

console.warn(
  '\n[rebuild] Source rebuild was not possible on this machine (usually missing C++ build tools).'
)
console.warn('[rebuild] Checking the shipped Node-API prebuild against Electron instead...')

const verifyResult = spawnSync(
  electronBinary,
  [join(root, 'scripts/verify-native.cjs')],
  {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1'
    }
  }
)

if (verifyResult.status === 0) {
  console.log(
    '[rebuild] The Node-API prebuild of better-sqlite3 loads correctly with Electron.'
  )
  console.log(
    '[rebuild] Install the platform C++ build tools and run "npm run rebuild:source" to force a source build.'
  )
  process.exit(0)
}

console.error('[rebuild] The native module is not compatible with Electron and no fallback succeeded.')
process.exit(1)

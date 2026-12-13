import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outputDirectory = join(root, 'out-smoke')
const outputFile = join(outputDirectory, 'connection.cjs')

rmSync(outputDirectory, { recursive: true, force: true })
mkdirSync(outputDirectory, { recursive: true })

try {
  await build({
    entryPoints: [join(root, 'src/main/db/connection.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['better-sqlite3'],
    outfile: outputFile,
    sourcemap: false,
    logLevel: 'warning'
  })
} catch (error) {
  console.error('[smoke:main] Unable to build the database smoke bundle', error)
  process.exit(1)
}

const require = createRequire(import.meta.url)
const electronBinary = require('electron')

if (typeof electronBinary !== 'string') {
  console.error('[smoke:main] Electron binary path is unavailable')
  process.exit(1)
}

const result = spawnSync(electronBinary, [join(root, 'scripts/smoke-worker.cjs')], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1'
  }
})

if (result.error !== undefined) {
  console.error('[smoke:main] Unable to run Electron as Node', result.error)
  process.exit(1)
}

process.exit(result.status ?? 1)

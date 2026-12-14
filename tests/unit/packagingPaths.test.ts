import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveNativeBindingPath } from '../../src/main/db/connection'
import { resolveWorkerFile } from '../../src/main/services/pairingRunner'

describe('packaged path resolution', () => {
  it('prefers the unpacked app.asar.unpacked native binding when present', () => {
    const directory = mkdtempSync(join(tmpdir(), 'arbiterdesk-packaging-'))

    try {
      const resources = join(directory, 'resources')
      const unpackedAddon = join(
        resources,
        'app.asar.unpacked',
        'node_modules',
        'better-sqlite3',
        'prebuilds',
        'win32-x64.node'
      )
      mkdirSync(dirname(unpackedAddon), { recursive: true })
      writeFileSync(unpackedAddon, 'unpacked-addon')

      const localAddon = join(
        directory,
        'node_modules',
        'better-sqlite3',
        'prebuilds',
        'win32-x64.node'
      )
      mkdirSync(dirname(localAddon), { recursive: true })
      writeFileSync(localAddon, 'local-addon')

      expect(
        resolveNativeBindingPath({
          resourcesPath: resources,
          cwd: directory,
          platform: 'win32',
          arch: 'x64'
        })
      ).toBe(unpackedAddon)

      expect(
        resolveNativeBindingPath({
          resourcesPath: join(directory, 'missing-resources'),
          cwd: directory,
          platform: 'win32',
          arch: 'x64'
        })
      ).toBe(localAddon)
      expect(
        resolveNativeBindingPath({
          resourcesPath: resources,
          cwd: directory,
          platform: 'linux',
          arch: 'x64'
        })
      ).toBeNull()
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })

  it('resolves the pairing worker from app.asar.unpacked when packaged', () => {
    const directory = mkdtempSync(join(tmpdir(), 'arbiterdesk-worker-'))

    try {
      const bundledBase = join(directory, 'app.asar', 'out', 'main')
      const unpackedWorker = join(
        directory,
        'app.asar.unpacked',
        'out',
        'main',
        'workers',
        'pairingWorker.js'
      )
      mkdirSync(dirname(unpackedWorker), { recursive: true })
      mkdirSync(join(bundledBase, 'workers'), { recursive: true })
      writeFileSync(join(bundledBase, 'workers', 'pairingWorker.js'), 'bundled')
      writeFileSync(unpackedWorker, 'unpacked')

      expect(resolveWorkerFile(bundledBase)).toBe(unpackedWorker)
      expect(resolveWorkerFile(join(directory, 'out', 'main'))).toBe(
        join(directory, 'out', 'main', 'workers', 'pairingWorker.js')
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})

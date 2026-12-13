'use strict'

const assert = require('node:assert/strict')
const Database = require('better-sqlite3')

let database = null

try {
  database = new Database(':memory:')
  const row = database.prepare('SELECT sqlite_version() AS version').get()

  assert.equal(typeof row.version, 'string')
  assert.match(row.version, /^\d+\.\d+\.\d+$/)

  console.log(JSON.stringify({
    ok: true,
    runtime: 'electron',
    electron: process.versions.electron,
    sqlite: row.version,
    abi: process.versions.modules
  }, null, 2))
} catch (error) {
  console.error('[verify:native] better-sqlite3 failed to load with Electron', error)
  process.exitCode = 1
} finally {
  if (database !== null) {
    database.close()
  }
}

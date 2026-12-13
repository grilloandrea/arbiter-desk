'use strict'

const assert = require('node:assert/strict')
const { existsSync, mkdtempSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const {
  openTournamentDatabase,
  readConnectionState
} = require('../out-smoke/connection.cjs')

const temporaryDirectory = mkdtempSync(join(tmpdir(), 'arbiterdesk-smoke-'))
const databasePath = join(temporaryDirectory, 'smoke.db')

let database = null

try {
  database = openTournamentDatabase(databasePath)

  const state = readConnectionState(database)

  assert.equal(state.foreignKeys, true, 'foreign keys must be enabled')
  assert.equal(state.journalMode, 'wal', 'journal mode must be WAL')
  assert.equal(state.synchronous, 2, 'synchronous must be FULL')
  assert.equal(state.busyTimeout, 5000, 'busy timeout must be 5000 ms')

  database.exec('CREATE TABLE smoke (id INTEGER PRIMARY KEY, value TEXT NOT NULL)')
  database.prepare('INSERT INTO smoke (value) VALUES (?)').run('offline-ok')

  const storedValue = database
    .prepare('SELECT value FROM smoke WHERE id = 1')
    .pluck()
    .get()

  assert.equal(storedValue, 'offline-ok', 'SQLite must persist and read data')
  assert.equal(existsSync(databasePath), true, 'the database file must exist')

  console.log(JSON.stringify({
    ok: true,
    temporaryDirectory,
    pragmas: state,
    roundTrip: storedValue
  }, null, 2))
} catch (error) {
  console.error('[smoke:main] SQLite smoke test failed', error)
  process.exitCode = 1
} finally {
  if (database !== null) {
    database.close()
  }

  rmSync(temporaryDirectory, { recursive: true, force: true })
}

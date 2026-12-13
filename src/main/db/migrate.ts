import type { SqliteDatabase } from './connection'
import { MIGRATIONS, type Migration } from './migrations/v1'

const REQUIRED_TABLES = [
  'tournaments',
  'teams',
  'players',
  'rounds',
  'matches',
  'games',
  'pairing_warnings',
  'audit_log'
] as const

export interface MigrationResult {
  readonly fromVersion: number
  readonly toVersion: number
  readonly applied: readonly Migration[]
}

interface MigrationRow {
  readonly version: number
  readonly name: string
}

function ensureMigrationTable(database: SqliteDatabase): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    )
  `)
}

function readApplied(database: SqliteDatabase): readonly MigrationRow[] {
  return database
    .prepare('SELECT version, name FROM schema_migrations ORDER BY version ASC')
    .all() as MigrationRow[]
}

function verifySchema(database: SqliteDatabase): void {
  const rows = database
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all() as { name: string }[]
  const names = new Set(rows.map((row) => row.name))

  for (const table of REQUIRED_TABLES) {
    if (!names.has(table)) {
      throw new Error(`Tournament schema is incomplete: missing table ${table}`)
    }
  }
}

/**
 * Applies embedded migrations in order. Each migration is its own transaction,
 * so a failure leaves the previous schema version intact.
 */
export function runMigrations(database: SqliteDatabase): MigrationResult {
  ensureMigrationTable(database)

  const appliedRows = readApplied(database)
  const knownVersions = new Set(MIGRATIONS.map((migration) => migration.version))

  for (const row of appliedRows) {
    if (!knownVersions.has(row.version)) {
      throw new Error(`Database contains unknown schema migration ${row.version} (${row.name})`)
    }
  }

  const appliedVersions = new Set(appliedRows.map((row) => row.version))
  const currentUserVersion = Number(database.pragma('user_version', { simple: true }))
  const knownMax = MIGRATIONS.reduce(
    (maximum, migration) => Math.max(maximum, migration.version),
    0
  )

  if (currentUserVersion > knownMax) {
    throw new Error(
      `Database schema version ${currentUserVersion} is newer than this application (${knownMax})`
    )
  }

  const applied: Migration[] = []
  let version = appliedRows.reduce(
    (maximum, row) => Math.max(maximum, row.version),
    0
  )

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) {
      continue
    }

    const apply = database.transaction(() => {
      database.exec(migration.sql)
      database
        .prepare(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
        )
        .run(migration.version, migration.name, new Date().toISOString())
      database.pragma(`user_version = ${migration.version}`)
    })

    apply()
    version = migration.version
    applied.push(migration)
  }

  if (applied.length === 0) {
    const maximumApplied = appliedRows.reduce(
      (maximum, row) => Math.max(maximum, row.version),
      0
    )

    if (currentUserVersion !== maximumApplied) {
      database.pragma(`user_version = ${maximumApplied}`)
    }
  }

  verifySchema(database)

  return {
    fromVersion: appliedRows.reduce((minimum, row) => Math.min(minimum, row.version), 0),
    toVersion: version,
    applied
  }
}

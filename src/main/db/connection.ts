import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export type SqliteDatabase = Database.Database

export interface ConnectionState {
  readonly foreignKeys: boolean
  readonly journalMode: string
  readonly synchronous: number
  readonly busyTimeout: number
}

export interface DatabaseStatus {
  readonly state: 'closed' | 'open'
  readonly journalMode: string | null
  readonly filePath: string | null
}

/**
 * Opens a single tournament database with the safety settings required by
 * ArbiterDesk. The database file must not be `:memory:` because tournament
 * data must be durable and WAL-backed.
 */
export function openTournamentDatabase(filePath: string): SqliteDatabase {
  const absolutePath = resolve(filePath)

  if (filePath.trim() === ':memory:' || absolutePath === ':memory:') {
    throw new Error('Tournament databases must be persisted to a file, not memory')
  }

  mkdirSync(dirname(absolutePath), { recursive: true })

  const database = new Database(absolutePath)

  try {
    database.pragma('foreign_keys = ON')

    const journalMode = database.pragma('journal_mode = WAL', { simple: true })

    if (typeof journalMode !== 'string' || journalMode.toLowerCase() !== 'wal') {
      throw new Error(`Unable to enable WAL mode: received ${String(journalMode)}`)
    }

    database.pragma('synchronous = FULL')
    database.pragma('busy_timeout = 5000')

    return database
  } catch (error) {
    database.close()
    throw error
  }
}

export function readConnectionState(database: SqliteDatabase): ConnectionState {
  return {
    foreignKeys: Number(database.pragma('foreign_keys', { simple: true })) === 1,
    journalMode: String(database.pragma('journal_mode', { simple: true })),
    synchronous: Number(database.pragma('synchronous', { simple: true })),
    busyTimeout: Number(database.pragma('busy_timeout', { simple: true }))
  }
}

/**
 * Owns at most one open tournament connection for the lifetime of the Main
 * process. Step 1 intentionally opens no database at startup: a connection is
 * created only when a tournament file is opened in a later step.
 */
export class DatabaseManager {
  private database: SqliteDatabase | null = null
  private currentFilePath: string | null = null

  get status(): DatabaseStatus {
    return {
      state: this.database === null ? 'closed' : 'open',
      journalMode: this.database === null
        ? null
        : String(this.database.pragma('journal_mode', { simple: true })),
      filePath: this.currentFilePath
    }
  }

  get filePath(): string | null {
    return this.currentFilePath
  }

  open(filePath: string): SqliteDatabase {
    if (this.database !== null) {
      throw new Error('A tournament database is already open')
    }

    const database = openTournamentDatabase(filePath)
    this.database = database
    this.currentFilePath = resolve(filePath)
    return database
  }

  requireConnection(): SqliteDatabase {
    if (this.database === null) {
      throw new Error('No tournament database is open')
    }

    return this.database
  }

  close(): void {
    if (this.database !== null) {
      this.database.close()
      this.database = null
      this.currentFilePath = null
    }
  }
}

export const databaseManager = new DatabaseManager()

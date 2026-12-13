import { existsSync, rmSync, statSync } from 'node:fs'
import { databaseManager, DatabaseManager, type DatabaseStatus, type SqliteDatabase } from '../db/connection'
import { runMigrations } from '../db/migrate'
import { appendAudit } from '../db/repositories/auditRepository'
import {
  countRows,
  getTournament,
  insertTournament,
  listRoundSummaries
} from '../db/repositories/tournamentRepository'
import { listPlayers } from '../db/repositories/playerRepository'
import { listTeams } from '../db/repositories/teamRepository'
import type {
  BackupFile,
  BackupReason,
  MutationResult,
  TournamentRecord,
  TournamentSnapshot
} from '../../shared/domain'
import { createBackup } from './backupService'
import { exportDatabaseTo } from './backupService'
import { CommandQueue } from './commandQueue'
import { AppError } from '../errors'

export interface MutationContext {
  readonly database: SqliteDatabase
  readonly tournamentId: string
  readonly revision: number
  readonly now: string
}

export interface MutationOutcome<T> extends MutationResult {
  readonly value: T
}

export interface SnapshotMutationOptions<T> {
  readonly reason: BackupReason
  readonly roundNumber?: number
  /** Aborts before snapshotting if the live revision differs. */
  readonly expectedRevision?: number
  readonly action: string
  readonly entityType: string | null
  readonly entityId: string | null
  readonly payload: unknown
  readonly task: (context: MutationContext) => T
}

function removeDatabaseFiles(filePath: string): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const path = `${filePath}${suffix}`

    if (existsSync(path)) {
      rmSync(path, { force: true })
    }
  }
}

/**
 * Owns the single open tournament connection and serialises every operation.
 * A mutation increments the revision, appends audit_log and commits before the
 * caller is allowed to broadcast.
 */
export class TournamentSession {
  private readonly queue = new CommandQueue()

  constructor(private readonly manager: DatabaseManager = databaseManager) {}

  get status(): DatabaseStatus {
    return this.manager.status
  }

  get isOpen(): boolean {
    return this.manager.status.state === 'open'
  }

  get filePath(): string | null {
    return this.manager.filePath
  }

  async open(filePath: string): Promise<TournamentSnapshot> {
    return this.queue.run(() => {
      if (this.manager.status.state === 'open') {
        throw new Error('A tournament is already open')
      }

      const database = this.manager.open(filePath)

      try {
        runMigrations(database)
        getTournament(database)
        return this.snapshotFrom(database)
      } catch (error) {
        this.manager.close()
        throw error
      }
    })
  }

  async createNew(
    filePath: string,
    tournament: TournamentRecord
  ): Promise<TournamentSnapshot> {
    return this.queue.run(() => {
      if (this.manager.status.state === 'open') {
        throw new Error('Close the current tournament before creating a new one')
      }

      if (existsSync(filePath) && statSync(filePath).size > 0) {
        throw new Error(`File already exists: ${filePath}`)
      }

      removeDatabaseFiles(filePath)
      const database = this.manager.open(filePath)

      try {
        runMigrations(database)
        const transaction = database.transaction(() => {
          insertTournament(database, tournament)
          appendAudit(database, {
            tournamentId: tournament.id,
            revision: tournament.revision,
            action: 'TOURNAMENT_CREATED',
            entityType: 'TOURNAMENT',
            entityId: tournament.id,
            payload: { name: tournament.name, mode: tournament.mode },
            createdAt: tournament.createdAt
          })
        })
        transaction()
        return this.snapshotFrom(database)
      } catch (error) {
        this.manager.close()
        removeDatabaseFiles(filePath)
        throw error
      }
    })
  }

  async close(): Promise<void> {
    await this.queue.run(() => {
      this.manager.close()
    })
  }

  async read<T>(task: (database: SqliteDatabase) => T): Promise<T> {
    return this.queue.run(() => task(this.requireDatabase()))
  }

  async mutate<T>(
    action: string,
    entityType: string | null,
    entityId: string | null,
    payload: unknown,
    task: (context: MutationContext) => T
  ): Promise<MutationOutcome<T>> {
    return this.queue.run(() => {
      const database = this.requireDatabase()
      return this.executeMutation(database, action, entityType, entityId, payload, task)
    })
  }

  /**
   * Mutation guarded by a revision captured before an asynchronous step (for
   * example the pairing worker). If anything committed in the meantime, the
   * computed pairings are discarded instead of being written as stale data.
   */
  async mutateGuarded<T>(
    expectedRevision: number,
    action: string,
    entityType: string | null,
    entityId: string | null,
    payload: unknown,
    task: (context: MutationContext) => T
  ): Promise<MutationOutcome<T>> {
    return this.queue.run(() => {
      const database = this.requireDatabase()
      return this.executeMutation(
        database,
        action,
        entityType,
        entityId,
        payload,
        task,
        expectedRevision
      )
    })
  }

  /**
   * Creates a verified snapshot and performs a mutation in one queue slot. If
   * the snapshot throws, no data, revision or audit row is touched.
   */
  async snapshotAndMutate<T>(
    options: SnapshotMutationOptions<T>
  ): Promise<MutationOutcome<T>> {
    return this.queue.run(async () => {
      const database = this.requireDatabase()
      const tournament = getTournament(database)

      if (
        options.expectedRevision !== undefined &&
        tournament.revision !== options.expectedRevision
      ) {
        throw new AppError(
          'STALE_REVISION',
          'The tournament changed while the operation was in progress',
          {
            expectedRevision: options.expectedRevision,
            actualRevision: tournament.revision
          }
        )
      }

      await this.performSnapshot(database, options.reason, options.roundNumber)

      return this.executeMutation(
        database,
        options.action,
        options.entityType,
        options.entityId,
        options.payload,
        options.task,
        options.expectedRevision
      )
    })
  }

  async snapshot(reason: BackupReason, roundNumber?: number): Promise<BackupFile> {
    return this.queue.run(() =>
      this.performSnapshot(this.requireDatabase(), reason, roundNumber)
    )
  }

  async exportDatabase(destinationPath: string): Promise<void> {
    await this.queue.run(async () => {
      await exportDatabaseTo(this.requireDatabase(), destinationPath)
    })
  }

  async getSnapshot(): Promise<TournamentSnapshot | null> {
    return this.queue.run(() => {
      if (!this.isOpen) {
        return null
      }

      return this.snapshotFrom(this.requireDatabase())
    })
  }

  async getTournament(): Promise<TournamentRecord> {
    return this.read((database) => getTournament(database))
  }

  private executeMutation<T>(
    database: SqliteDatabase,
    action: string,
    entityType: string | null,
    entityId: string | null,
    payload: unknown,
    task: (context: MutationContext) => T,
    expectedRevision?: number
  ): MutationOutcome<T> {
    const transaction = database.transaction(() => {
      const tournament = getTournament(database)

      if (
        expectedRevision !== undefined &&
        tournament.revision !== expectedRevision
      ) {
        throw new AppError(
          'STALE_REVISION',
          'The tournament changed while the operation was in progress',
          {
            expectedRevision,
            actualRevision: tournament.revision
          }
        )
      }

      const revision = tournament.revision + 1
      const now = new Date().toISOString()
      const context: MutationContext = {
        database,
        tournamentId: tournament.id,
        revision,
        now
      }
      const value = task(context)

      if (value instanceof Promise) {
        throw new Error('Mutation tasks must be synchronous')
      }

      database
        .prepare('UPDATE tournaments SET revision = ?, updated_at = ? WHERE id = ?')
        .run(revision, now, tournament.id)

      appendAudit(database, {
        tournamentId: tournament.id,
        revision,
        action,
        entityType,
        entityId,
        payload,
        createdAt: now
      })

      return {
        value,
        revision,
        tournamentId: tournament.id
      }
    })

    return transaction()
  }

  private async performSnapshot(
    database: SqliteDatabase,
    reason: BackupReason,
    roundNumber?: number
  ): Promise<BackupFile> {
    const filePath = this.requireFilePath()
    const tournament = getTournament(database)

    return createBackup(
      database,
      filePath,
      tournament.name,
      reason,
      roundNumber
    )
  }

  private snapshotFrom(database: SqliteDatabase): TournamentSnapshot {
    return {
      tournament: getTournament(database),
      teams: listTeams(database),
      players: listPlayers(database),
      rounds: listRoundSummaries(database),
      counts: countRows(database),
      filePath: this.requireFilePath()
    }
  }

  private requireDatabase(): SqliteDatabase {
    if (!this.isOpen) {
      throw new Error('No tournament is open')
    }

    return this.manager.requireConnection()
  }

  private requireFilePath(): string {
    const filePath = this.manager.filePath

    if (filePath === null) {
      throw new Error('No tournament file is open')
    }

    return filePath
  }
}

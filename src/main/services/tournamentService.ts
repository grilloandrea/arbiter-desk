import { existsSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { extname, resolve } from 'node:path'
import Database from 'better-sqlite3'
import {
  AUDIT_DEFAULT_LIMIT,
  AUDIT_MAX_LIMIT,
  type AuditListRequest,
  type AuditListResult,
  type BackupFile,
  type CreateBackupInput,
  type DeleteBackupResult,
  type TournamentRecord,
  type TournamentSettingsInput,
  type TournamentSnapshot,
  type TournamentStatus,
  type TournamentUpdatedEvent
} from '../../shared/domain'
import {
  countRows,
  getTournament,
  updateTournamentSettings,
  updateTournamentStatus
} from '../db/repositories/tournamentRepository'
import { countAuditEntries, listAuditEntries } from '../db/repositories/auditRepository'
import { recalculateAllTeamAverages } from '../db/repositories/teamRepository'
import { AppError } from '../errors'
import {
  copyDatabaseCandidate,
  deleteBackupFile,
  listBackups as listBackupFiles,
  replaceDatabaseFile,
  resolveBackupPath,
  verifyDatabaseCandidate
} from './backupService'
import {
  exportPortableJson,
  importPortableJson
} from './portabilityService'
import type { PreferencesService } from './preferencesService'
import type { TournamentSession } from './tournamentSession'

const PAIRING_RULESET = 'CUSTOM_WEIGHTED_SWISS_V1'
const TIEBREAK_RULESET = 'SIMPLIFIED_C07_V1'

function ensureDbExtension(filePath: string): string {
  return extname(filePath).toLowerCase() === '.db' ? filePath : `${filePath}.db`
}

function ensureJsonExtension(filePath: string): string {
  return extname(filePath).toLowerCase() === '.json' ? filePath : `${filePath}.json`
}

function normalizeAuditPage(request: AuditListRequest): { offset: number; limit: number } {
  const offset = request.offset ?? 0
  const limit = request.limit ?? AUDIT_DEFAULT_LIMIT

  if (!Number.isInteger(offset) || offset < 0) {
    throw new AppError('INVALID_INPUT', 'offset must be a non-negative integer')
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > AUDIT_MAX_LIMIT) {
    throw new AppError(
      'INVALID_INPUT',
      `limit must be an integer between 1 and ${AUDIT_MAX_LIMIT}`
    )
  }

  return { offset, limit }
}

function settingsFromRecord(record: TournamentRecord): TournamentSettingsInput {
  return {
    name: record.name,
    mode: record.mode,
    pairingSystem: record.pairingSystem,
    roundRobinCycles: record.roundRobinCycles,
    totalRounds: record.totalRounds,
    boardsPerTeam: record.boardsPerTeam,
    enforceBoardOrder: record.enforceBoardOrder,
    scoringGame: record.scoringGame,
    scoringMatch: record.scoringMatch,
    initialRankingRule: record.initialRankingRule,
    initialSeed: record.initialSeed,
    initialColor: record.initialColor,
    tieBreaks: record.tieBreaks,
    byePointsMode: record.byePointsMode,
    categoryReferenceYear: record.categoryReferenceYear
  }
}

export class TournamentService {
  constructor(
    private readonly session: TournamentSession,
    private readonly preferences: PreferencesService,
    private readonly broadcast: (event: TournamentUpdatedEvent) => void,
    private readonly appVersion: string
  ) {}

  private emit(
    tournamentId: string,
    revision: number,
    scope: TournamentUpdatedEvent['scope'],
    reason: string
  ): void {
    this.broadcast({ tournamentId, revision, scope, reason })
  }

  async create(
    settings: TournamentSettingsInput,
    requestedPath: string
  ): Promise<TournamentSnapshot> {
    const filePath = ensureDbExtension(requestedPath)
    const now = new Date().toISOString()
    const tournament: TournamentRecord = {
      id: randomUUID(),
      name: settings.name,
      mode: settings.mode,
      pairingSystem: settings.pairingSystem,
      pairingRuleset: PAIRING_RULESET,
      tiebreakRuleset: TIEBREAK_RULESET,
      roundRobinCycles: settings.roundRobinCycles,
      totalRounds: settings.totalRounds,
      boardsPerTeam: settings.boardsPerTeam,
      enforceBoardOrder: settings.enforceBoardOrder,
      scoringGame: settings.scoringGame,
      scoringMatch: settings.scoringMatch,
      initialRankingRule: settings.initialRankingRule,
      initialSeed: settings.initialSeed ?? null,
      initialColor: settings.initialColor,
      tieBreaks: settings.tieBreaks,
      byePointsMode: settings.byePointsMode,
      categoryReferenceYear: settings.categoryReferenceYear ?? null,
      status: 'SETUP',
      revision: 1,
      createdAt: now,
      updatedAt: now
    }

    const snapshot = await this.session.createNew(filePath, tournament)
    this.preferences.recordOpen(snapshot.tournament, filePath)
    this.emit(snapshot.tournament.id, snapshot.tournament.revision, 'TOURNAMENT', 'CREATED')
    return snapshot
  }

  async open(filePath: string): Promise<TournamentSnapshot> {
    const snapshot = await this.session.open(ensureDbExtension(filePath))
    this.preferences.recordOpen(snapshot.tournament, snapshot.filePath)
    this.emit(snapshot.tournament.id, snapshot.tournament.revision, 'TOURNAMENT', 'OPENED')
    return snapshot
  }

  async openRecent(recentId: string): Promise<TournamentSnapshot> {
    const recent = this.preferences.findRecent(recentId)

    if (recent === null) {
      throw new AppError('RECENT_NOT_FOUND', 'Recent tournament not found')
    }

    if (recent.missing) {
      throw new AppError('FILE_NOT_FOUND', `Tournament file is missing: ${recent.filePath}`)
    }

    return this.open(recent.filePath)
  }

  async readSettings(recentId: string): Promise<TournamentSettingsInput> {
    const recent = this.preferences.findRecent(recentId)

    if (recent === null || recent.missing) {
      throw new AppError('RECENT_NOT_FOUND', 'Recent tournament is missing')
    }

    const database = new Database(recent.filePath, { readonly: true, fileMustExist: true })

    try {
      const check = String(database.pragma('quick_check', { simple: true }))

      if (check.toLowerCase() !== 'ok') {
        throw new AppError('INVALID_DATABASE', 'Tournament failed quick_check')
      }

      return settingsFromRecord(getTournament(database))
    } finally {
      database.close()
    }
  }

  async close(): Promise<boolean> {
    const snapshot = await this.session.getSnapshot()

    if (snapshot === null) {
      return false
    }

    await this.session.close()
    this.emit(snapshot.tournament.id, snapshot.tournament.revision, 'TOURNAMENT', 'CLOSED')
    return true
  }

  async getSnapshot(): Promise<TournamentSnapshot | null> {
    return this.session.getSnapshot()
  }

  async updateSettings(settings: TournamentSettingsInput): Promise<{
    revision: number
    tournamentId: string
  }> {
    const current = await this.session.getTournament()

    if (current.status !== 'SETUP') {
      throw new AppError(
        'TOURNAMENT_LOCKED',
        'Settings can only be changed while the tournament is in SETUP'
      )
    }

    const counts = await this.session.read((database) => countRows(database))

    if (settings.mode !== current.mode && counts.players + counts.teams > 0) {
      throw new AppError(
        'SETTINGS_CONFLICT',
        'Tournament mode cannot change while players or teams exist'
      )
    }

    if (settings.pairingSystem !== current.pairingSystem && counts.rounds > 0) {
      throw new AppError(
        'SETTINGS_CONFLICT',
        'Pairing system cannot change after rounds exist'
      )
    }

    if (settings.boardsPerTeam !== current.boardsPerTeam && counts.rounds > 0) {
      throw new AppError(
        'SETTINGS_CONFLICT',
        'Boards per team cannot change after rounds exist'
      )
    }

    const outcome = await this.session.mutate(
      'TOURNAMENT_SETTINGS_UPDATED',
      'TOURNAMENT',
      current.id,
      { settings },
      ({ database }) => {
        updateTournamentSettings(database, settings)

        if (settings.mode === 'TEAM' && settings.boardsPerTeam !== current.boardsPerTeam) {
          recalculateAllTeamAverages(database, settings.boardsPerTeam)
        }
      }
    )

    this.emit(current.id, outcome.revision, 'SETTINGS', 'SETTINGS_UPDATED')
    return { revision: outcome.revision, tournamentId: current.id }
  }

  async setStatus(status: TournamentStatus): Promise<{
    revision: number
    tournamentId: string
  }> {
    const current = await this.session.getTournament()

    if (current.status === status) {
      throw new AppError('NO_CHANGE', 'Tournament already has this status')
    }

    if (current.status === 'SETUP' && status !== 'ACTIVE') {
      throw new AppError('INVALID_STATUS_TRANSITION', 'SETUP can only become ACTIVE')
    }

    if (status === 'SETUP') {
      throw new AppError('INVALID_STATUS_TRANSITION', 'A tournament cannot return to SETUP')
    }

    if (status === 'ACTIVE') {
      const counts = await this.session.read((database) => countRows(database))

      if (current.mode === 'INDIVIDUAL' && counts.players < 2) {
        throw new AppError('NOT_ENOUGH_PARTICIPANTS', 'At least two players are required')
      }

      if (current.mode === 'TEAM' && counts.teams < 2) {
        throw new AppError('NOT_ENOUGH_PARTICIPANTS', 'At least two teams are required')
      }
    }

    const outcome = await this.session.mutate(
      'TOURNAMENT_STATUS_CHANGED',
      'TOURNAMENT',
      current.id,
      { from: current.status, to: status },
      ({ database }) => {
        updateTournamentStatus(database, status)
      }
    )

    this.preferences.updateRecentStatus(current.id, status)
    this.emit(current.id, outcome.revision, 'STATUS', 'STATUS_CHANGED')
    return { revision: outcome.revision, tournamentId: current.id }
  }

  async createBackup(input: CreateBackupInput): Promise<BackupFile> {
    return this.session.snapshot(input.reason, input.roundNumber)
  }

  /**
   * Mandatory Step 5 hook: call before generating/regenerating a round. If the
   * snapshot throws, the caller must abort the generation.
   */
  async prepareRoundGeneration(roundNumber: number): Promise<BackupFile> {
    return this.session.snapshot('ROUND_GENERATION', roundNumber)
  }

  /**
   * Mandatory Step 5 hook: call before reopening or correcting a historical
   * result that changes dependent standings.
   */
  async prepareRetroactiveCorrection(): Promise<BackupFile> {
    return this.session.snapshot('RETROACTIVE_CORRECTION')
  }

  async listBackups(): Promise<readonly BackupFile[]> {
    const filePath = this.session.filePath

    if (filePath === null) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    return listBackupFiles(filePath)
  }

  async listAudit(request: AuditListRequest = {}): Promise<AuditListResult> {
    const { offset, limit } = normalizeAuditPage(request)

    if (!this.session.isOpen) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    return this.session.read((database) => {
      const tournament = getTournament(database)
      const total = countAuditEntries(database, tournament.id)
      const entries = listAuditEntries(database, tournament.id, offset, limit)

      return {
        entries,
        total,
        offset,
        limit,
        revision: tournament.revision
      }
    })
  }

  async restoreBackup(fileName: string): Promise<TournamentSnapshot> {
    const currentPath = this.session.filePath

    if (currentPath === null) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    const current = await this.session.getTournament()
    const candidatePath = resolveBackupPath(currentPath, fileName)
    const candidate = verifyDatabaseCandidate(candidatePath)

    if (candidate.schemaVersion < 1) {
      throw new AppError('INVALID_DATABASE', 'The selected backup has no tournament schema')
    }

    if (candidate.tournamentId !== current.id) {
      throw new AppError(
        'BACKUP_TOURNAMENT_MISMATCH',
        'The selected backup belongs to a different tournament'
      )
    }

    await this.session.snapshot('RESTORE')
    await this.session.close()

    try {
      replaceDatabaseFile(candidatePath, currentPath)
    } catch (error) {
      await this.session.open(currentPath)
      throw error
    }

    const restored = await this.session.open(currentPath)
    const outcome = await this.session.mutate(
      'DATABASE_RESTORED',
      'TOURNAMENT',
      restored.tournament.id,
      { fileName },
      () => undefined
    )
    this.preferences.recordOpen(restored.tournament, currentPath)
    this.emit(restored.tournament.id, outcome.revision, 'RESTORE', 'BACKUP_RESTORED')
    return (await this.session.getSnapshot()) as TournamentSnapshot
  }

  async deleteBackup(fileName: string): Promise<DeleteBackupResult> {
    const currentPath = this.session.filePath

    if (currentPath === null) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    const outcome = await this.session.read((database) => {
      const tournament = getTournament(database)
      const result = deleteBackupFile(currentPath, fileName)
      return { tournament, result }
    })

    this.emit(
      outcome.tournament.id,
      outcome.tournament.revision,
      'BACKUP',
      'BACKUP_DELETED'
    )
    return outcome.result
  }

  async exportDatabase(destinationPath: string): Promise<string> {
    const sourcePath = this.session.filePath

    if (sourcePath === null) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    const destination = ensureDbExtension(destinationPath)

    if (resolve(destination) === resolve(sourcePath)) {
      throw new AppError('INVALID_DESTINATION', 'Choose a destination other than the open database')
    }

    await this.session.exportDatabase(destination)
    return destination
  }

  async importDatabase(
    candidatePath: string,
    destinationPath: string
  ): Promise<TournamentSnapshot> {
    if (!existsSync(candidatePath) || statSync(candidatePath).size === 0) {
      throw new AppError('FILE_NOT_FOUND', 'Selected database does not exist')
    }

    const candidate = verifyDatabaseCandidate(candidatePath)

    if (candidate.schemaVersion < 1) {
      throw new AppError('INVALID_DATABASE', 'Selected database has no tournament schema')
    }

    const destination = ensureDbExtension(destinationPath)
    const currentPath = this.session.filePath

    if (currentPath !== null) {
      await this.session.snapshot('BEFORE_IMPORT_DATABASE')
      await this.session.close()
    }

    try {
      await copyDatabaseCandidate(candidatePath, destination)
    } catch (error) {
      if (currentPath !== null) {
        await this.session.open(currentPath)
      }
      throw error
    }

    const snapshot = await this.session.open(destination)
    const outcome = await this.session.mutate(
      'DATABASE_IMPORTED',
      'TOURNAMENT',
      snapshot.tournament.id,
      { source: candidatePath },
      () => undefined
    )
    this.preferences.recordOpen(snapshot.tournament, destination)
    this.emit(snapshot.tournament.id, outcome.revision, 'RESTORE', 'DATABASE_IMPORTED')
    return (await this.session.getSnapshot()) as TournamentSnapshot
  }

  async exportJson(destinationPath: string): Promise<string> {
    const destination = ensureJsonExtension(destinationPath)

    await this.session.read((database) => {
      exportPortableJson(database, destination, this.appVersion)
    })

    return destination
  }

  async importJson(
    sourcePath: string,
    destinationPath: string
  ): Promise<TournamentSnapshot> {
    if (!existsSync(sourcePath)) {
      throw new AppError('FILE_NOT_FOUND', 'Selected JSON file does not exist')
    }

    const destination = ensureDbExtension(destinationPath)
    const currentPath = this.session.filePath

    if (currentPath !== null) {
      await this.session.snapshot('BEFORE_IMPORT_JSON')
      await this.session.close()
    }

    try {
      importPortableJson(sourcePath, destination)
    } catch (error) {
      if (currentPath !== null) {
        await this.session.open(currentPath)
      }
      throw error
    }

    const snapshot = await this.session.open(destination)
    const outcome = await this.session.mutate(
      'JSON_IMPORTED',
      'TOURNAMENT',
      snapshot.tournament.id,
      { source: sourcePath },
      () => undefined
    )
    this.preferences.recordOpen(snapshot.tournament, destination)
    this.emit(snapshot.tournament.id, outcome.revision, 'RESTORE', 'JSON_IMPORTED')
    return (await this.session.getSnapshot()) as TournamentSnapshot
  }
}

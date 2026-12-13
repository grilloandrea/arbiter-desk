import { AppError } from '../errors'
import type {
  BackupReason,
  CreateBackupInput,
  DuplicateStrategy,
  Gender,
  ImportCommitRequest,
  ImportField,
  InitialColor,
  InitialRankingRule,
  PairingSystem,
  PlayerDraft,
  PlayerUpdateInput,
  ReorderInput,
  ScoringGame,
  ScoringMatch,
  TeamDraft,
  TeamUpdateInput,
  TieBreakCode,
  TitleCategory,
  TournamentMode,
  TournamentSettingsInput,
  TournamentStatus,
  TransferPlayerInput
} from '../../shared/domain'

const TIE_BREAKS: readonly TieBreakCode[] = [
  'BH-C1',
  'BH',
  'SB',
  'GP',
  'DE',
  'WIN',
  'BWG'
]

const TITLES: readonly TitleCategory[] = [
  'GM',
  'IM',
  'FM',
  'CM',
  'M',
  'CN',
  '1N',
  '2N',
  '3N',
  'NC'
]

const IMPORT_FIELDS: readonly ImportField[] = [
  'firstName',
  'lastName',
  'teamName',
  'club',
  'tpn',
  'rosterOrder',
  'titleCategory',
  'gender',
  'birthYear',
  'eloFide',
  'eloFsi',
  'federation',
  'fideId',
  'isActive'
]

const BACKUP_REASONS: readonly BackupReason[] = [
  'MANUAL',
  'MASS_IMPORT',
  'ROUND_GENERATION',
  'RETROACTIVE_CORRECTION',
  'RESTORE',
  'DESTRUCTIVE_OPERATION',
  'BEFORE_IMPORT_DATABASE',
  'BEFORE_IMPORT_JSON'
]

function invalid(message: string, details?: Record<string, unknown>): never {
  throw new AppError('INVALID_INPUT', message, details)
}

function record(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    invalid(`${label} must be an object`)
  }

  return value as Record<string, unknown>
}

function text(value: unknown, label: string, min = 1, max = 200): string {
  if (typeof value !== 'string') {
    invalid(`${label} must be a string`)
  }

  const trimmed = value.trim()

  if (trimmed.length < min || trimmed.length > max) {
    invalid(`${label} must have length ${min}..${max}`)
  }

  return trimmed
}

function optionalText(value: unknown, label: string, max = 200): string | null {
  if (value === null || value === undefined || value === '') {
    return null
  }

  return text(value, label, 1, max)
}

function integer(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    invalid(`${label} must be an integer in ${min}..${max}`)
  }

  return value
}

function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') {
    invalid(`${label} must be a boolean`)
  }

  return value
}

function optionalPositiveInteger(value: unknown, label: string): number | null {
  if (value === null || value === undefined) {
    return null
  }

  return integer(value, label, 1, Number.MAX_SAFE_INTEGER)
}

function pausedRounds(value: unknown, label: string): number[] {
  if (!Array.isArray(value)) {
    invalid(`${label} must be an array`)
  }

  const result = value.map((entry) =>
    integer(entry, `${label} entry`, 1, Number.MAX_SAFE_INTEGER)
  )
  return [...new Set(result)].sort((left, right) => left - right)
}

export function validateTournamentSettings(value: unknown): TournamentSettingsInput {
  const input = record(value, 'settings')
  const mode = input.mode as TournamentMode

  if (mode !== 'INDIVIDUAL' && mode !== 'TEAM') {
    invalid('mode must be INDIVIDUAL or TEAM')
  }

  const pairingSystem = input.pairingSystem as PairingSystem

  if (pairingSystem !== 'SWISS' && pairingSystem !== 'ROUND_ROBIN') {
    invalid('pairingSystem must be SWISS or ROUND_ROBIN')
  }

  const scoringGame = input.scoringGame as ScoringGame

  if (scoringGame !== '1-0.5-0' && scoringGame !== '3-1-0') {
    invalid('scoringGame must be 1-0.5-0 or 3-1-0')
  }

  const scoringMatch = input.scoringMatch as ScoringMatch

  if (scoringMatch !== '2-1-0' && scoringMatch !== '3-1-0') {
    invalid('scoringMatch must be 2-1-0 or 3-1-0')
  }

  const initialRankingRule = input.initialRankingRule as InitialRankingRule

  if (
    initialRankingRule !== 'FIDE_FSI' &&
    initialRankingRule !== 'FSI_FIDE' &&
    initialRankingRule !== 'FIDE_FIRST' &&
    initialRankingRule !== 'MANUAL' &&
    initialRankingRule !== 'RANDOM'
  ) {
    invalid('initialRankingRule is invalid')
  }

  const initialColor = input.initialColor as InitialColor

  if (initialColor !== 'W' && initialColor !== 'B') {
    invalid('initialColor must be W or B')
  }

  if (!Array.isArray(input.tieBreaks)) {
    invalid('tieBreaks must be an array')
  }

  const tieBreaks: TieBreakCode[] = []
  const seen = new Set<TieBreakCode>()

  for (const entry of input.tieBreaks) {
    if (typeof entry !== 'string' || !TIE_BREAKS.includes(entry as TieBreakCode)) {
      invalid(`Unknown tie-break: ${String(entry)}`)
    }

    if (seen.has(entry as TieBreakCode)) {
      invalid(`Duplicate tie-break: ${entry}`)
    }

    seen.add(entry as TieBreakCode)
    tieBreaks.push(entry as TieBreakCode)
  }

  const byePointsMode = input.byePointsMode

  if (byePointsMode !== 0 && byePointsMode !== 0.5) {
    invalid('byePointsMode must be 0 or 0.5')
  }

  const categoryReferenceYear =
    input.categoryReferenceYear === null || input.categoryReferenceYear === undefined
      ? null
      : integer(input.categoryReferenceYear, 'categoryReferenceYear', 1900, 2100)

  const roundRobinCycles = input.roundRobinCycles

  if (roundRobinCycles !== 1 && roundRobinCycles !== 2) {
    invalid('roundRobinCycles must be 1 or 2')
  }

  return {
    name: text(input.name, 'name', 1, 120),
    mode,
    pairingSystem,
    roundRobinCycles,
    totalRounds: integer(input.totalRounds, 'totalRounds', 1, Number.MAX_SAFE_INTEGER),
    boardsPerTeam: integer(
      input.boardsPerTeam,
      'boardsPerTeam',
      1,
      Number.MAX_SAFE_INTEGER
    ),
    enforceBoardOrder: boolean(input.enforceBoardOrder, 'enforceBoardOrder'),
    scoringGame,
    scoringMatch,
    initialRankingRule,
    initialSeed: optionalText(input.initialSeed, 'initialSeed', 200),
    initialColor,
    tieBreaks,
    byePointsMode,
    categoryReferenceYear
  }
}

function validatePlayerDraft(value: unknown): PlayerDraft {
  const input = record(value, 'player')
  const gender = input.gender as Gender

  if (gender !== 'M' && gender !== 'F') {
    invalid('gender must be M or F')
  }

  const titleCategory = input.titleCategory as TitleCategory

  if (!TITLES.includes(titleCategory)) {
    invalid('titleCategory is invalid')
  }

  return {
    firstName: text(input.firstName, 'firstName', 1, 100),
    lastName: text(input.lastName, 'lastName', 1, 100),
    gender,
    birthYear:
      input.birthYear === null || input.birthYear === undefined
        ? null
        : integer(input.birthYear, 'birthYear', 1900, 2100),
    titleCategory,
    eloFide: integer(input.eloFide, 'eloFide', 0, 4000),
    eloFsi: integer(input.eloFsi, 'eloFsi', 0, 4000),
    federation: text(input.federation, 'federation', 2, 8).toUpperCase(),
    fideId: optionalText(input.fideId, 'fideId', 40),
    isActive: boolean(input.isActive, 'isActive'),
    pausedRounds: pausedRounds(input.pausedRounds, 'pausedRounds'),
    tpn: optionalPositiveInteger(input.tpn, 'tpn'),
    teamId: optionalText(input.teamId, 'teamId', 80),
    rosterOrder: optionalPositiveInteger(input.rosterOrder, 'rosterOrder')
  }
}

export function validatePlayerCreate(value: unknown): PlayerDraft {
  return validatePlayerDraft(value)
}

export function validatePlayerUpdate(value: unknown): PlayerUpdateInput {
  const input = record(value, 'player')
  const draft = validatePlayerDraft(input)

  return {
    ...draft,
    id: text(input.id, 'playerId', 1, 80),
    confirmTransfer:
      input.confirmTransfer === undefined
        ? false
        : boolean(input.confirmTransfer, 'confirmTransfer')
  }
}

export function validateTeamCreate(value: unknown): TeamDraft {
  const input = record(value, 'team')

  return {
    name: text(input.name, 'teamName', 1, 100),
    club: optionalText(input.club, 'club', 100),
    tpn: optionalPositiveInteger(input.tpn, 'tpn'),
    isWithdrawn: boolean(input.isWithdrawn, 'isWithdrawn'),
    pausedRounds: pausedRounds(input.pausedRounds, 'pausedRounds')
  }
}

export function validateTeamUpdate(value: unknown): TeamUpdateInput {
  const input = record(value, 'team')

  return {
    ...validateTeamCreate(input),
    id: text(input.id, 'teamId', 1, 80)
  }
}

export function validateReorder(value: unknown): ReorderInput {
  const input = record(value, 'reorder')

  if (!Array.isArray(input.orderedIds) || input.orderedIds.length === 0) {
    invalid('orderedIds must be a non-empty array')
  }

  const orderedIds = input.orderedIds.map((entry) => text(entry, 'orderedId', 1, 80))
  const unique = new Set(orderedIds)

  if (unique.size !== orderedIds.length) {
    invalid('orderedIds contains duplicates')
  }

  if (input.kind === 'TPN') {
    return { kind: 'TPN', orderedIds }
  }

  if (input.kind === 'ROSTER') {
    return {
      kind: 'ROSTER',
      teamId: text(input.teamId, 'teamId', 1, 80),
      orderedIds
    }
  }

  invalid('reorder kind must be TPN or ROSTER')
}

export function validateTransfer(value: unknown): TransferPlayerInput {
  const input = record(value, 'transfer')

  return {
    playerId: text(input.playerId, 'playerId', 1, 80),
    teamId: text(input.teamId, 'teamId', 1, 80),
    rosterOrder:
      input.rosterOrder === undefined
        ? undefined
        : integer(input.rosterOrder, 'rosterOrder', 1, Number.MAX_SAFE_INTEGER),
    confirmHistoryChange: boolean(input.confirmHistoryChange, 'confirmHistoryChange')
  }
}

export function validateImportCommit(value: unknown): ImportCommitRequest {
  const input = record(value, 'import')
  const mappingInput = record(input.mapping, 'mapping')
  const mapping: Record<ImportField, number | null> = {
    firstName: null,
    lastName: null,
    teamName: null,
    club: null,
    tpn: null,
    rosterOrder: null,
    titleCategory: null,
    gender: null,
    birthYear: null,
    eloFide: null,
    eloFsi: null,
    federation: null,
    fideId: null,
    isActive: null
  }

  for (const field of IMPORT_FIELDS) {
    const column = mappingInput[field]

    if (column === null || column === undefined) {
      mapping[field] = null
    } else {
      mapping[field] = integer(column, `mapping.${field}`, 0, 10_000)
    }
  }

  const strategy = input.strategy as DuplicateStrategy

  if (strategy !== 'SKIP' && strategy !== 'UPDATE' && strategy !== 'CREATE') {
    invalid('strategy must be SKIP, UPDATE or CREATE')
  }

  return {
    token: text(input.token, 'token', 1, 200),
    mapping,
    strategy
  }
}

export function validateBackupInput(value: unknown): CreateBackupInput {
  const input = record(value, 'backup')
  const reason = input.reason as BackupReason

  if (!BACKUP_REASONS.includes(reason)) {
    invalid('backup reason is invalid')
  }

  return {
    reason,
    roundNumber:
      input.roundNumber === undefined
        ? undefined
        : integer(input.roundNumber, 'roundNumber', 1, Number.MAX_SAFE_INTEGER)
  }
}

export function validateStatus(value: unknown): TournamentStatus {
  if (value !== 'SETUP' && value !== 'ACTIVE' && value !== 'COMPLETED') {
    throw new AppError('INVALID_INPUT', 'status must be SETUP, ACTIVE or COMPLETED')
  }

  return value
}

export function validateId(value: unknown, label = 'id'): string {
  return text(value, label, 1, 100)
}

export function validateFileName(value: unknown): string {
  const name = text(value, 'fileName', 1, 200)

  if (name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    invalid('fileName must be a plain file name')
  }

  return name
}

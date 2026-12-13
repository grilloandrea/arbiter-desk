/**
 * Shared domain contracts used by the Main process, the preload bridge and the
 * renderer. This module must stay free of Electron, Node and database imports.
 */

export type TournamentMode = 'INDIVIDUAL' | 'TEAM'

export type PairingSystem = 'SWISS' | 'ROUND_ROBIN'

export type TournamentStatus = 'SETUP' | 'ACTIVE' | 'COMPLETED'

export type ScoringGame = '1-0.5-0' | '3-1-0'

export type ScoringMatch = '2-1-0' | '3-1-0'

export type InitialRankingRule = 'FIDE_FSI' | 'FSI_FIDE' | 'FIDE_FIRST' | 'MANUAL' | 'RANDOM'

export type InitialColor = 'W' | 'B'

export type TieBreakCode = 'BH-C1' | 'BH' | 'SB' | 'GP' | 'DE' | 'WIN' | 'BWG'

export type Gender = 'M' | 'F'

export type TitleCategory = 'GM' | 'IM' | 'FM' | 'CM' | 'M' | 'CN' | '1N' | '2N' | '3N' | 'NC'

export type RoundStatus = 'DRAFT' | 'PUBLISHED' | 'COMPLETED'

export interface TournamentRecord {
  readonly id: string
  readonly name: string
  readonly mode: TournamentMode
  readonly pairingSystem: PairingSystem
  readonly pairingRuleset: string
  readonly tiebreakRuleset: string
  readonly roundRobinCycles: 1 | 2
  readonly totalRounds: number
  readonly boardsPerTeam: number
  readonly enforceBoardOrder: boolean
  readonly scoringGame: ScoringGame
  readonly scoringMatch: ScoringMatch
  readonly initialRankingRule: InitialRankingRule
  readonly initialSeed: string | null
  readonly initialColor: InitialColor
  readonly tieBreaks: readonly TieBreakCode[]
  readonly byePointsMode: 0 | 0.5
  readonly categoryReferenceYear: number | null
  readonly status: TournamentStatus
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
}

export interface TournamentSettingsInput {
  readonly name: string
  readonly mode: TournamentMode
  readonly pairingSystem: PairingSystem
  readonly roundRobinCycles: 1 | 2
  readonly totalRounds: number
  readonly boardsPerTeam: number
  readonly enforceBoardOrder: boolean
  readonly scoringGame: ScoringGame
  readonly scoringMatch: ScoringMatch
  readonly initialRankingRule: InitialRankingRule
  readonly initialSeed?: string | null
  readonly initialColor: InitialColor
  readonly tieBreaks: readonly TieBreakCode[]
  readonly byePointsMode: 0 | 0.5
  readonly categoryReferenceYear?: number | null
}

export interface TeamRecord {
  readonly id: string
  readonly tournamentId: string
  readonly tpn: number
  readonly name: string
  readonly club: string | null
  readonly averageElo: number
  readonly averageEloSum: number
  readonly averageEloCount: number
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
  readonly createdAt: string
}

export interface PlayerRecord {
  readonly id: string
  readonly tournamentId: string
  readonly teamId: string | null
  readonly tpn: number | null
  readonly rosterOrder: number | null
  readonly firstName: string
  readonly lastName: string
  readonly gender: Gender
  readonly birthYear: number | null
  readonly titleCategory: TitleCategory
  readonly eloFide: number
  readonly eloFsi: number
  readonly federation: string
  readonly fideId: string | null
  readonly isActive: boolean
  readonly pausedRounds: readonly number[]
  readonly createdAt: string
  readonly updatedAt: string
}

export interface RoundSummary {
  readonly id: string
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly matchCount: number
  readonly generatedAt: string | null
  readonly publishedAt: string | null
  readonly completedAt: string | null
}

export interface TournamentCounts {
  readonly teams: number
  readonly players: number
  readonly rounds: number
  readonly matches: number
  readonly games: number
}

export interface TournamentSnapshot {
  readonly tournament: TournamentRecord
  readonly teams: readonly TeamRecord[]
  readonly players: readonly PlayerRecord[]
  readonly rounds: readonly RoundSummary[]
  readonly counts: TournamentCounts
  readonly filePath: string
}

export interface RecentTournament {
  /** Opaque identifier accepted by tournament.openRecent. Never a path. */
  readonly id: string
  readonly tournamentId: string
  readonly name: string
  readonly filePath: string
  readonly fileName: string
  readonly mode: TournamentMode
  readonly status: TournamentStatus
  readonly openedAt: string
  readonly missing: boolean
}

export interface AppPreferences {
  readonly recentTournaments: readonly RecentTournament[]
  readonly lastOpenDirectory: string | null
  readonly lastExportDirectory: string | null
  readonly lastImportDirectory: string | null
}

export interface PlayerDraft {
  readonly firstName: string
  readonly lastName: string
  readonly gender: Gender
  readonly birthYear: number | null
  readonly titleCategory: TitleCategory
  readonly eloFide: number
  readonly eloFsi: number
  readonly federation: string
  readonly fideId: string | null
  readonly isActive: boolean
  readonly pausedRounds: readonly number[]
  readonly tpn?: number | null
  readonly teamId?: string | null
  readonly rosterOrder?: number | null
}

export interface PlayerUpdateInput extends PlayerDraft {
  readonly id: string
  /** Required to move a player to another team after the tournament started. */
  readonly confirmTransfer?: boolean
}

export interface TeamDraft {
  readonly name: string
  readonly club: string | null
  readonly tpn?: number | null
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
}

export interface TeamUpdateInput extends TeamDraft {
  readonly id: string
}

export type ReorderInput =
  | { readonly kind: 'TPN'; readonly orderedIds: readonly string[] }
  | {
      readonly kind: 'ROSTER'
      readonly teamId: string
      readonly orderedIds: readonly string[]
    }

export interface TransferPlayerInput {
  readonly playerId: string
  readonly teamId: string
  readonly rosterOrder?: number
  readonly confirmHistoryChange: boolean
}

export type DuplicateStrategy = 'SKIP' | 'UPDATE' | 'CREATE'

export type ImportField =
  | 'firstName'
  | 'lastName'
  | 'teamName'
  | 'club'
  | 'tpn'
  | 'rosterOrder'
  | 'titleCategory'
  | 'gender'
  | 'birthYear'
  | 'eloFide'
  | 'eloFsi'
  | 'federation'
  | 'fideId'
  | 'isActive'

export type ImportMapping = Readonly<Record<ImportField, number | null>>

export interface ImportAnalysis {
  readonly token: string
  readonly fileName: string
  readonly fileType: 'CSV' | 'XLSX'
  readonly sheetName: string | null
  readonly headers: readonly string[]
  readonly sampleRows: readonly (readonly string[])[]
  readonly totalRows: number
  readonly suggestedMapping: ImportMapping
  readonly warnings: readonly string[]
}

export interface ImportCommitRequest {
  readonly token: string
  readonly mapping: ImportMapping
  readonly strategy: DuplicateStrategy
}

export interface ImportRowError {
  readonly rowNumber: number
  readonly message: string
}

export interface ImportReport {
  readonly imported: number
  readonly updated: number
  readonly skipped: number
  readonly teamsCreated: number
  readonly errors: readonly ImportRowError[]
  readonly revision: number
}

export type BackupReason =
  | 'MANUAL'
  | 'MASS_IMPORT'
  | 'ROUND_GENERATION'
  | 'RETROACTIVE_CORRECTION'
  | 'RESTORE'
  | 'DESTRUCTIVE_OPERATION'
  | 'BEFORE_IMPORT_DATABASE'
  | 'BEFORE_IMPORT_JSON'

export interface BackupFile {
  readonly fileName: string
  readonly sizeBytes: number
  readonly createdAt: string
  readonly reason: string
}

export interface CreateBackupInput {
  readonly reason: BackupReason
  readonly roundNumber?: number
}

export type TournamentUpdateScope =
  | 'TOURNAMENT'
  | 'SETTINGS'
  | 'STATUS'
  | 'PLAYERS'
  | 'TEAMS'
  | 'IMPORT'
  | 'BACKUP'
  | 'RESTORE'
  | 'EXPORT'

export interface TournamentUpdatedEvent {
  readonly tournamentId: string
  readonly revision: number
  readonly scope: TournamentUpdateScope
  readonly reason: string
  readonly roundNumber?: number
}

export interface IpcError {
  readonly code: string
  readonly message: string
  readonly details?: Readonly<Record<string, unknown>>
}

export type IpcResponse<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: IpcError }

export interface MutationResult {
  readonly revision: number
  readonly tournamentId: string
}

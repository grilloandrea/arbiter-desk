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

export type GameResult =
  | 'PENDING'
  | '1-0'
  | '0-1'
  | '1/2-1/2'
  | '1F-0F'
  | '0F-1F'
  | '0F-0F'
  | 'BYE'

export type MatchByeType =
  | 'NONE'
  | 'PAIRING_BYE'
  | 'REQUESTED_BYE'
  | 'FORFEIT'
  | 'SCHEDULED_BYE'

export type MatchOrigin = 'ENGINE' | 'MANUAL' | 'BERGER' | 'LATE_ENTRY' | 'ABSENCE'

export type RoundWarningSeverity = 'INFO' | 'WARNING'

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

export interface RemoveRecentResult {
  readonly removed: boolean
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

export interface DeleteBackupResult {
  readonly fileName: string
  readonly deleted: boolean
}

export type TournamentUpdateScope =
  | 'TOURNAMENT'
  | 'SETTINGS'
  | 'STATUS'
  | 'PLAYERS'
  | 'TEAMS'
  | 'ROUNDS'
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

export const AUDIT_DEFAULT_LIMIT = 50
export const AUDIT_MAX_LIMIT = 200

export interface AuditListRequest {
  readonly offset?: number
  readonly limit?: number
}

export interface AuditEntryView {
  readonly id: string
  readonly revision: number
  readonly action: string
  readonly entityType: string | null
  readonly entityId: string | null
  readonly payload: unknown
  readonly createdAt: string
}

export interface AuditListResult {
  readonly entries: readonly AuditEntryView[]
  readonly total: number
  readonly offset: number
  readonly limit: number
  readonly revision: number
}

/**
 * Round manager read model. It is a plain serialisable projection: the renderer
 * never receives database rows, engine objects or paths.
 */
export interface RoundOverview {
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly matchCount: number
  readonly pendingCount: number
  /** Stored input hash differs from the current canonical pairing input. */
  readonly stale: boolean
  readonly generatedAt: string | null
  readonly publishedAt: string | null
  readonly completedAt: string | null
}

export interface RoundWarningView {
  readonly id: string
  readonly code: string
  readonly severity: RoundWarningSeverity
  readonly message: string
  readonly entityIds: readonly string[]
  readonly tableNumber: number | null
  readonly acknowledged: boolean
}

export interface RoundGameView {
  readonly boardNumber: number
  readonly whitePlayerId: string | null
  readonly blackPlayerId: string | null
  readonly whiteName: string | null
  readonly blackName: string | null
  readonly result: GameResult
}

export interface RoundMatchView {
  readonly id: string
  readonly tableNumber: number
  readonly whiteEntityId: string
  readonly blackEntityId: string | null
  readonly whiteName: string
  readonly blackName: string | null
  readonly byeType: MatchByeType
  readonly origin: MatchOrigin
  readonly isManual: boolean
  readonly whiteMatchPointsX2: number
  readonly blackMatchPointsX2: number
  readonly whiteBoardPointsX2: number
  readonly blackBoardPointsX2: number
  /** Individual matches only. Null for team matches and byes without a board. */
  readonly result: GameResult | null
  readonly games: readonly RoundGameView[]
  readonly warnings: readonly RoundWarningView[]
}

export interface RoundDetailView {
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly engineVersion: string | null
  readonly inputHash: string | null
  readonly stale: boolean
  readonly generatedAt: string | null
  readonly publishedAt: string | null
  readonly completedAt: string | null
  readonly pendingCount: number
  readonly matches: readonly RoundMatchView[]
  readonly warnings: readonly RoundWarningView[]
}

export interface StandingTieBreakView {
  readonly code: TieBreakCode
  readonly value: number | null
  readonly scale: 1 | 2 | 4
  readonly applicable: boolean
}

export interface StandingRowView {
  readonly entityId: string
  readonly tpn: number
  readonly displayName: string
  readonly rank: number
  readonly position: number
  readonly exAequo: boolean
  readonly scoreX2: number
  readonly gamePointsX2: number
  readonly matchPointsX2: number | null
  readonly wins: number
  readonly draws: number
  readonly losses: number
  readonly encounters: number
  readonly tieBreaks: readonly StandingTieBreakView[]
}

export interface RoundStandingsView {
  readonly throughRound: number | null
  readonly rows: readonly StandingRowView[]
  readonly warnings: readonly { readonly code: string; readonly message: string }[]
}

export interface RoundParticipantView {
  readonly id: string
  readonly displayName: string
  readonly tpn: number | null
  readonly rosterOrder: number | null
  readonly teamId: string | null
  readonly isActive: boolean
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
  readonly entryRound: number
  readonly scoreX2: number
}

export interface RoundManagerState {
  readonly tournamentId: string
  readonly revision: number
  readonly tournamentStatus: TournamentStatus
  readonly mode: TournamentMode
  readonly pairingSystem: PairingSystem
  readonly boardsPerTeam: number
  readonly enforceBoardOrder: boolean
  readonly totalRounds: number
  readonly suggestedRoundNumber: number
  readonly rounds: readonly RoundOverview[]
  readonly detail: RoundDetailView | null
  readonly standings: RoundStandingsView | null
  readonly participants: readonly RoundParticipantView[]
  /** Cached match totals that do not match a fresh calculation from source data. */
  readonly cacheWarnings: readonly string[]
}

export interface RoundStateRequest {
  readonly roundNumber?: number
}

export interface GenerateRoundInput {
  readonly roundNumber: number
  readonly regenerate?: boolean
  /**
   * Allows generating when the previous round is PUBLISHED with pending
   * results. A warning is recorded; it is never the silent default.
   */
  readonly confirmPendingPrevious?: boolean
  /**
   * Allows regenerating a PUBLISHED/COMPLETED round. Existing results are
   * destroyed and the round returns to DRAFT.
   */
  readonly confirmDestructive?: boolean
}

export interface DraftPairingInput {
  readonly tableNumber: number
  readonly whiteEntityId: string
  readonly blackEntityId: string | null
  readonly byeType: MatchByeType
}

export interface SaveDraftPairingsInput {
  readonly roundNumber: number
  readonly pairings: readonly DraftPairingInput[]
}

export interface InvertMatchInput {
  readonly roundNumber: number
  readonly tableNumber: number
}

export interface RoundResultInput {
  readonly roundNumber: number
  readonly tableNumber: number
  readonly result: GameResult
}

export interface BoardResultInput {
  readonly roundNumber: number
  readonly tableNumber: number
  readonly boardNumber: number
  readonly result: GameResult
}

export interface MatchForfeitInput {
  readonly roundNumber: number
  readonly tableNumber: number
  /** Null records a double forfeit with zero points for both sides. */
  readonly winnerEntityId: string | null
}

export interface SaveLineupsInput {
  readonly roundNumber: number
  readonly tableNumber: number
  readonly homePlayerIds: readonly (string | null)[]
  readonly awayPlayerIds: readonly (string | null)[]
  readonly confirmCorrection?: boolean
}

export interface AcknowledgeWarningInput {
  readonly roundNumber: number
  readonly warningId: string
}

export type AvailabilityAction =
  | 'PAUSE_ROUND'
  | 'UNPAUSE_ROUND'
  | 'WITHDRAW'
  | 'REACTIVATE'

export interface AvailabilityInput {
  readonly entityId: string
  readonly action: AvailabilityAction
  /** Required for PAUSE_ROUND and UNPAUSE_ROUND. */
  readonly roundNumber?: number
}

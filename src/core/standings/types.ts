import type { Color, EntityId, GameResult, PairingMode } from '../types'

/**
 * Tie-break identifiers implemented by SIMPLIFIED_C07_V1.
 *
 * They are applied in the configured order. A criterion that cannot be
 * evaluated for a tied group is skipped, never converted to zero.
 */
export type TieBreakCode = 'BH-C1' | 'BH' | 'SB' | 'GP' | 'DE' | 'WIN' | 'BWG'

export type ScoringGame = '1-0.5-0' | '3-1-0'

export type ScoringMatch = '2-1-0' | '3-1-0'

export type StandingByeType =
  | 'NONE'
  | 'PAIRING_BYE'
  | 'REQUESTED_BYE'
  | 'SCHEDULED_BYE'
  | 'FORFEIT'

export type StandingPairingSystem = 'SWISS' | 'ROUND_ROBIN'

/**
 * Integer units used by a tie-break value:
 * - `2`: half-points (`_x2`), the same unit as primary scores;
 * - `4`: quarter-points (`_x4`), required because individual SB multiplies two
 *   half-point values and can produce a quarter point;
 * - `1`: plain counts (WIN, BWG).
 */
export type TieBreakScale = 1 | 2 | 4

export interface StandingsParticipant {
  readonly id: EntityId
  readonly tpn: number
  readonly displayName?: string
}

/**
 * One board of a team match. In individual mode board games are not used:
 * the result is stored directly on `StandingsMatch`.
 */
export interface StandingsBoardGame {
  readonly boardNumber: number
  readonly whitePlayerId: EntityId | null
  readonly blackPlayerId: EntityId | null
  readonly result: GameResult
}

/**
 * One pairing unit.
 *
 * Individual mode: `whiteEntityId` and `blackEntityId` are players and
 * `result` is the single game result. Team mode: they are teams and `games`
 * contains one entry per board.
 *
 * Byes and match-level forfeits have `byeType !== 'NONE'`; their points are
 * derived from the documented tournament rules, not from stored totals.
 */
export interface StandingsMatch {
  readonly tableNumber: number
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId | null
  readonly byeType: StandingByeType
  /** Individual mode only. Missing means `PENDING`. */
  readonly result?: GameResult
  /** Team mode only. */
  readonly games?: readonly StandingsBoardGame[]
  /**
   * Required for a match-level `FORFEIT` when both entities are present.
   * When the opponent is absent (`blackEntityId === null`) the white entity is
   * the forfeit winner.
   */
  readonly forfeitWinnerEntityId?: EntityId
  /**
   * Explicit award for a requested bye. Late entry uses 0 even when the
   * configured requested-bye mode is 0.5. Missing means the configured mode.
   */
  readonly requestedByePointsX2?: number
}

export interface StandingsRound {
  readonly roundNumber: number
  readonly matches: readonly StandingsMatch[]
}

export interface StandingsConfig {
  readonly mode: PairingMode
  readonly scoringGame: ScoringGame
  readonly scoringMatch: ScoringMatch
  /** Value of an individual requested bye in games, or a team requested bye in match points. */
  readonly byePointsMode: 0 | 0.5
  readonly boardsPerTeam?: number
  readonly pairingSystem?: StandingPairingSystem
  readonly tieBreaks: readonly TieBreakCode[]
}

export interface StandingsInput {
  readonly participants: readonly StandingsParticipant[]
  readonly rounds: readonly StandingsRound[]
  readonly config: StandingsConfig
}

export type EncounterOrigin = 'BOARD' | 'BYE' | 'FORFEIT' | 'PENDING'

/**
 * One participant's view of one match. Virtual encounters have
 * `opponentId === null` and `isVirtual === true`.
 */
export interface EncounterRecord {
  readonly roundNumber: number
  readonly tableNumber: number
  readonly opponentId: EntityId | null
  readonly color: Color | null
  readonly byeType: StandingByeType
  readonly isVirtual: boolean
  readonly origin: EncounterOrigin
  readonly ownGamePointsX2: number
  readonly opponentGamePointsX2: number
  readonly ownMatchPointsX2: number | null
  readonly opponentMatchPointsX2: number | null
  /** Number of board games represented by this encounter. */
  readonly boards: number
  readonly forfeitedBoards: number
  readonly hasPendingBoards: boolean
  readonly overTheBoardWins: number
  readonly overTheBoardDraws: number
  readonly overTheBoardLosses: number
  /** Over-the-board wins obtained with Black (per team in team mode). */
  readonly blackWins: number
}

export interface TieBreakContribution {
  readonly roundNumber: number
  readonly tableNumber: number
  readonly opponentId: EntityId | null
  readonly isVirtual: boolean
  readonly opponentScoreX2: number
  readonly ownPointsX2: number
  /**
   * Exact contribution in the criterion's own unit:
   * opponent score for BH, opponent score × own points for SB,
   * own GP for GP, 1 for a counted WIN/BWG, own points for DE.
   */
  readonly weightedValue: number
  readonly counted: boolean
}

export interface TieBreakValue {
  readonly code: TieBreakCode
  readonly applicable: boolean
  /** Exact integer value in units of `1 / scale` point. Null when not applicable. */
  readonly value: number | null
  readonly scale: TieBreakScale
  readonly contributions: readonly TieBreakContribution[]
}

export interface RankingTraceGroup {
  readonly value: number | null
  readonly scale: TieBreakScale
  readonly memberIds: readonly EntityId[]
}

export interface RankingTraceStep {
  readonly code: 'SCORE' | TieBreakCode
  /** True when the criterion could be evaluated for at least one tied group. */
  readonly applicable: boolean
  /** Number of groups the criterion was actually evaluated on. */
  readonly appliedGroups: number
  /** Number of tied groups skipped because the criterion did not apply. */
  readonly skippedGroups: number
  readonly groups: readonly RankingTraceGroup[]
}

export interface StandingRecord {
  readonly entityId: EntityId
  readonly tpn: number
  readonly displayName: string
  /** Competition rank (`1, 1, 3, ...`). Equal ranks mean ex aequo. */
  readonly rank: number
  /** Display position; stable by TPN and never used as a tie-break. */
  readonly position: number
  readonly exAequo: boolean
  /** Primary score: game points (individual) or match points (team). */
  readonly scoreX2: number
  /** Team match points. Null in individual mode. */
  readonly matchPointsX2: number | null
  /** Over-the-board game points, including converted forfeit/byes. */
  readonly gamePointsX2: number
  readonly byeCount: number
  readonly forfeitCount: number
  readonly overTheBoardWins: number
  readonly overTheBoardDraws: number
  readonly overTheBoardLosses: number
  readonly encounters: readonly EncounterRecord[]
  readonly tieBreaks: readonly TieBreakValue[]
}

export type StandingsWarningCode =
  | 'BUCHHOLZ_IN_ROUND_ROBIN'
  | 'GP_IGNORED_IN_INDIVIDUAL'
  | 'PENDING_RESULTS'
  | 'DOUBLE_FORFEIT'

export interface StandingsWarning {
  readonly code: StandingsWarningCode
  readonly severity: 'INFO' | 'WARNING'
  readonly message: string
  readonly entityIds: readonly EntityId[]
}

export interface StandingsResult {
  readonly mode: PairingMode
  /** Round limit requested by the caller. Null means "all rounds". */
  readonly throughRound: number | null
  readonly lastIncludedRound: number | null
  readonly rows: readonly StandingRecord[]
  readonly trace: readonly RankingTraceStep[]
  readonly warnings: readonly StandingsWarning[]
  readonly engineVersion: string
  readonly ruleset: string
}

export type StandingsErrorCode =
  | 'INVALID_CONFIG'
  | 'INVALID_PARTICIPANT'
  | 'INVALID_ROUND'
  | 'INVALID_MATCH'
  | 'INVALID_RESULT'
  | 'UNKNOWN_ENTITY'

export interface StandingsError {
  readonly code: StandingsErrorCode
  readonly message: string
  readonly details: Readonly<Record<string, unknown>>
}

export type StandingsOutcome =
  | { readonly ok: true; readonly result: StandingsResult }
  | { readonly ok: false; readonly error: StandingsError }

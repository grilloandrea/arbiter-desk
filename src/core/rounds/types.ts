import type {
  Color,
  EntityId,
  GameResult,
  PairingConfig,
  PairingInput,
  PairingMode
} from '../types'
import type {
  StandingByeType,
  StandingPairingSystem,
  StandingsConfig,
  StandingsError,
  StandingsMatch,
  StandingsParticipant,
  StandingsResult
} from '../standings/types'

export type RoundState = 'DRAFT' | 'PUBLISHED' | 'COMPLETED'

export type RoundMatchByeType = StandingByeType

export type RoundWarningCode =
  | 'REMATCH'
  | 'COLOR_THREE_IN_A_ROW'
  | 'COLOR_DIFF_EXCEEDED'
  | 'DOUBLE_FLOAT'
  | 'BYE_REPEATED'
  | 'PAIRING_BYE_ASSIGNED'
  | 'MANUAL_PAIRING'
  | 'CACHE_MISMATCH'

export interface RoundWarningDetail {
  readonly code: RoundWarningCode
  readonly severity: 'INFO' | 'WARNING'
  readonly message: string
  readonly entityIds: readonly EntityId[]
  readonly tableNumber: number | null
}

export interface HistoryParticipant extends StandingsParticipant {
  readonly isActive: boolean
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
  /**
   * First round in which the participant is eligible. It is derived from the
   * participant creation timestamp and the generated rounds, so a late entry
   * receives requested byes for every earlier round exactly once.
   */
  readonly entryRound: number
}

export interface HistoryRound {
  readonly roundNumber: number
  readonly status: RoundState
  readonly matches: readonly StandingsMatch[]
}

export interface RoundHistoryInput {
  readonly roundNumber: number
  readonly pairingConfig: PairingConfig
  readonly standingsConfig: StandingsConfig
  readonly participants: readonly HistoryParticipant[]
  readonly rounds: readonly HistoryRound[]
}

export type RoundHistoryOutcome =
  | {
      readonly ok: true
      readonly pairingInput: PairingInput
      readonly standings: StandingsResult
    }
  | {
      readonly ok: false
      readonly error: StandingsError
    }

export interface AnalysisParticipant {
  readonly id: EntityId
  readonly tpn: number
  readonly scoreX2: number
  readonly colorHistory: readonly Color[]
  readonly opponentIds: readonly EntityId[]
  readonly lastFloat: 'UP' | 'DOWN' | 'NONE'
  readonly hasPairingBye: boolean
}

export interface AnalysisGame {
  readonly boardNumber: number
  readonly result: GameResult
}

export interface AnalysisMatch {
  readonly tableNumber: number
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId | null
  readonly byeType: RoundMatchByeType
  readonly games?: readonly AnalysisGame[]
}

export interface RoundAnalysisInput {
  readonly roundNumber: number
  readonly mode: PairingMode
  readonly matches: readonly AnalysisMatch[]
  readonly participants: readonly AnalysisParticipant[]
}

export interface MatchScoreInput {
  readonly mode: PairingMode
  readonly byeType: RoundMatchByeType
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId | null
  readonly result?: GameResult
  readonly games?: readonly {
    readonly boardNumber: number
    readonly whitePlayerId: EntityId | null
    readonly blackPlayerId: EntityId | null
    readonly result: GameResult
  }[]
  readonly forfeitWinnerEntityId?: EntityId | null
  readonly byePointsMode: 0 | 0.5
  /** Overrides the configured requested-bye value (late entry always 0). */
  readonly requestedByePointsX2?: number
  readonly boardsPerTeam: number
  readonly scoringGame: StandingsConfig['scoringGame']
  readonly scoringMatch: StandingsConfig['scoringMatch']
}

export interface MatchScore {
  readonly whiteMatchPointsX2: number
  readonly blackMatchPointsX2: number
  readonly whiteBoardPointsX2: number
  readonly blackBoardPointsX2: number
  readonly pending: boolean
}

export interface DraftPairing {
  readonly tableNumber: number
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId | null
  readonly byeType: RoundMatchByeType
}

export interface DraftParticipant {
  readonly id: EntityId
  readonly isActive: boolean
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
}

export interface DraftValidationInput {
  readonly roundNumber: number
  readonly pairingSystem: StandingPairingSystem
  readonly pairings: readonly DraftPairing[]
  readonly participants: readonly DraftParticipant[]
}

export type DraftValidationOutcome =
  | { readonly ok: true }
  | {
      readonly ok: false
      readonly code:
        | 'EMPTY_PAIRINGS'
        | 'INVALID_TABLE'
        | 'DUPLICATE_TABLE'
        | 'UNKNOWN_ENTITY'
        | 'DUPLICATE_ENTITY'
        | 'SELF_PAIRING'
        | 'MISSING_OPPONENT'
        | 'INVALID_BYE'
        | 'UNAVAILABLE_ENTITY'
        | 'MISSING_PARTICIPANT'
        | 'PAUSED_ENTITY_PAIRED'
      readonly message: string
      readonly entityIds: readonly EntityId[]
    }

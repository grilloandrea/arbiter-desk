export type EntityId = string

export type Color = 'W' | 'B'

export type FloatDirection = 'UP' | 'DOWN' | 'NONE'

export type PairingMode = 'INDIVIDUAL' | 'TEAM'

export type TitleCategory = 'GM' | 'IM' | 'FM' | 'CM' | 'M' | 'CN' | '1N' | '2N' | '3N' | 'NC'

export type RankingRule = 'FIDE_FSI' | 'FSI_FIDE' | 'FIDE_FIRST' | 'MANUAL' | 'RANDOM'

export type GameResult =
  | 'PENDING'
  | '1-0'
  | '0-1'
  | '1/2-1/2'
  | '1F-0F'
  | '0F-1F'
  | '0F-0F'
  | 'BYE'

export type ByeType = 'PAIRING_BYE' | 'REQUESTED_BYE' | 'SCHEDULED_BYE'

export interface PlayerSeed {
  readonly id: EntityId
  readonly firstName: string
  readonly lastName: string
  readonly eloFide: number
  readonly eloFsi: number
  readonly titleCategory: TitleCategory
}

export interface RankedPlayer extends PlayerSeed {
  readonly tpn: number
}

export interface TeamSeed {
  readonly id: EntityId
  readonly name: string
  readonly averageElo: number
}

export interface RankedTeam extends TeamSeed {
  readonly tpn: number
}

/**
 * Pure input for one participant (player or team) at the start of a round.
 * `colorHistory` and `opponentIds` contain over-the-board games only.
 */
export interface PairingParticipant {
  readonly id: EntityId
  readonly tpn: number
  readonly scoreX2: number
  readonly colorHistory: readonly Color[]
  readonly opponentIds: readonly EntityId[]
  readonly lastFloat: FloatDirection
  readonly hasPairingBye: boolean
  readonly hasForfeitWin: boolean
  readonly isActive: boolean
  readonly isWithdrawn: boolean
  readonly pausedRounds: readonly number[]
  readonly entryRound: number
}

export interface PairingConfig {
  readonly mode: PairingMode
  readonly totalRounds: number
  readonly byePointsMode: 0 | 0.5
  readonly initialColor: Color
  readonly boardsPerTeam?: number
  readonly allowLastRoundColorExceptions?: boolean
}

export interface PairingInput {
  readonly roundNumber: number
  readonly config: PairingConfig
  readonly participants: readonly PairingParticipant[]
}

export interface PairingWarning {
  readonly code:
    | 'COLOR_EXCEPTION'
    | 'DOUBLE_FLOAT'
    | 'CROSS_GROUP'
    | 'PAIRING_BYE_ASSIGNED'
  readonly severity: 'INFO' | 'WARNING'
  readonly message: string
  readonly entityIds: readonly EntityId[]
}

export interface PairingPair {
  readonly tableNumber: number
  /**
   * Individual mode: player with White. Team mode: home team.
   */
  readonly whiteEntityId: EntityId
  /**
   * Individual mode: player with Black. Team mode: away team.
   */
  readonly blackEntityId: EntityId
  readonly scoreGapX2: number
  readonly groupGap: number
  readonly colorPenalty: number
  readonly warnings: readonly PairingWarning[]
}

export interface PairingByeAward {
  readonly entityId: EntityId
  readonly pointsX2: number
  readonly boardPointsX2: number
}

export interface RequestedByeAward {
  readonly entityId: EntityId
  readonly roundNumber: number
  readonly reason: 'PAUSED' | 'LATE_ENTRY'
  readonly pointsX2: number
  readonly boardPointsX2: number
}

export interface PairingResult {
  readonly roundNumber: number
  readonly pairs: readonly PairingPair[]
  readonly pairingBye: PairingByeAward | null
  readonly requestedByes: readonly RequestedByeAward[]
  readonly warnings: readonly PairingWarning[]
  readonly engineVersion: string
}

export type PairingErrorCode =
  | 'INVALID_INPUT'
  | 'BYE_ELIGIBILITY_EXHAUSTED'
  | 'NO_VALID_PAIRING'
  | 'MATCHING_FAILED'
  | 'COST_OVERFLOW'

export interface PairingError {
  readonly code: PairingErrorCode
  readonly message: string
  readonly roundNumber: number
  readonly participantIds: readonly EntityId[]
  readonly details: Readonly<Record<string, unknown>>
}

export type PairingOutcome =
  | { readonly ok: true; readonly result: PairingResult }
  | { readonly ok: false; readonly error: PairingError }

export interface BergerParticipant {
  readonly id: EntityId
  readonly tpn: number
}

export interface BergerPair {
  readonly tableNumber: number
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId
}

export interface BergerRound {
  readonly roundNumber: number
  readonly pairs: readonly BergerPair[]
  readonly byeEntityId: EntityId | null
  readonly byePointsX2: 0
}

export interface BergerSchedule {
  readonly rounds: readonly BergerRound[]
  readonly cycles: 1 | 2
  readonly participantCount: number
  readonly hasDummy: boolean
}

export interface RosterPlayer {
  readonly id: EntityId
  readonly rosterOrder: number
  readonly elo: number
  readonly isActive: boolean
}

export interface TeamAverageElo {
  readonly sum: number
  readonly count: number
  readonly average: number
}

export interface TeamBoardGame {
  readonly boardNumber: number
  readonly whitePlayerId: EntityId | null
  readonly blackPlayerId: EntityId | null
  readonly result: GameResult
}

export interface TeamGamesInput {
  readonly boardsPerTeam: number
  readonly homeLineup: readonly (EntityId | null)[]
  readonly awayLineup: readonly (EntityId | null)[]
}

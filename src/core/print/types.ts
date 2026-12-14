import type {
  GameResult,
  MatchByeType,
  MatchOrigin,
  PlayerRecord,
  RoundStatus,
  TeamRecord,
  TournamentRecord
} from '../../shared/domain'

export interface PrintSourceGame {
  readonly boardNumber: number
  readonly whitePlayerId: string | null
  readonly blackPlayerId: string | null
  readonly result: GameResult
}

export interface PrintSourceMatch {
  readonly tableNumber: number
  readonly whiteEntityId: string
  readonly blackEntityId: string | null
  readonly byeType: MatchByeType
  readonly origin: MatchOrigin
  readonly result: GameResult
  readonly games: readonly PrintSourceGame[]
  readonly forfeitWinnerEntityId: string | null
  readonly requestedByePointsX2?: number
  readonly isManual: boolean
}

export interface PrintSourceRound {
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly matches: readonly PrintSourceMatch[]
}

/**
 * Plain, serialisable tournament snapshot consumed by the pure print
 * builders. Main adapts SQLite rows to this shape once per document.
 */
export interface PrintSource {
  readonly tournament: TournamentRecord
  readonly players: readonly PlayerRecord[]
  readonly teams: readonly TeamRecord[]
  readonly rounds: readonly PrintSourceRound[]
  readonly generatedAt: string
}

export class PrintBuildError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
    this.name = 'PrintBuildError'
  }
}

export function playerDisplayName(player: PlayerRecord): string {
  return `${player.lastName} ${player.firstName}`.trim()
}

export function teamDisplayName(team: TeamRecord): string {
  return team.name
}

export function entityName(
  source: PrintSource,
  entityId: string | null
): string | null {
  if (entityId === null) {
    return null
  }

  if (source.tournament.mode === 'TEAM') {
    const team = source.teams.find((entry) => entry.id === entityId)
    return team === undefined ? entityId : teamDisplayName(team)
  }

  const player = source.players.find((entry) => entry.id === entityId)
  return player === undefined ? entityId : playerDisplayName(player)
}

export function resolvePrintRound(
  source: PrintSource,
  roundNumber: number | null | undefined
): PrintSourceRound {
  const sorted = [...source.rounds].sort(
    (left, right) => left.roundNumber - right.roundNumber
  )

  if (roundNumber === null || roundNumber === undefined) {
    const latest = sorted[sorted.length - 1]

    if (latest === undefined) {
      throw new PrintBuildError(
        'ROUND_NOT_FOUND',
        'No round has been generated for this tournament'
      )
    }

    return latest
  }

  const found = sorted.find((round) => round.roundNumber === roundNumber)

  if (found === undefined) {
    throw new PrintBuildError(
      'ROUND_NOT_FOUND',
      `Round ${roundNumber} does not exist`
    )
  }

  return found
}

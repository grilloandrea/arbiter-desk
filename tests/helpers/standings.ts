import type { GameResult } from '../../src/core/types'
import { calculateStandings } from '../../src/core/standings/standings'
import type {
  StandingsBoardGame,
  StandingsConfig,
  StandingsInput,
  StandingsMatch,
  StandingsParticipant,
  StandingsResult,
  StandingsRound,
  TieBreakCode
} from '../../src/core/standings/types'

export function participant(
  id: string,
  tpn: number,
  displayName?: string
): StandingsParticipant {
  return { id, tpn, ...(displayName === undefined ? {} : { displayName }) }
}

export function individualMatch(
  tableNumber: number,
  whiteEntityId: string,
  blackEntityId: string | null,
  result: GameResult,
  overrides: Partial<StandingsMatch> = {}
): StandingsMatch {
  return {
    tableNumber,
    whiteEntityId,
    blackEntityId,
    byeType: 'NONE',
    result,
    ...overrides
  }
}

export function byeMatch(
  tableNumber: number,
  entityId: string,
  byeType: 'PAIRING_BYE' | 'REQUESTED_BYE' | 'SCHEDULED_BYE' | 'FORFEIT',
  overrides: Partial<StandingsMatch> = {}
): StandingsMatch {
  return {
    tableNumber,
    whiteEntityId: entityId,
    blackEntityId: null,
    byeType,
    ...overrides
  }
}

export function boardGame(
  boardNumber: number,
  whitePlayerId: string | null,
  blackPlayerId: string | null,
  result: GameResult
): StandingsBoardGame {
  return { boardNumber, whitePlayerId, blackPlayerId, result }
}

export function teamMatch(
  tableNumber: number,
  whiteEntityId: string,
  blackEntityId: string | null,
  games: readonly StandingsBoardGame[],
  overrides: Partial<StandingsMatch> = {}
): StandingsMatch {
  return {
    tableNumber,
    whiteEntityId,
    blackEntityId,
    byeType: 'NONE',
    games,
    ...overrides
  }
}

export function round(
  roundNumber: number,
  matches: readonly StandingsMatch[]
): StandingsRound {
  return { roundNumber, matches }
}

export function individualConfig(
  overrides: Partial<StandingsConfig> = {}
): StandingsConfig {
  return {
    mode: 'INDIVIDUAL',
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    byePointsMode: 0,
    tieBreaks: [],
    ...overrides
  }
}

export function teamConfig(
  overrides: Partial<StandingsConfig> = {}
): StandingsConfig {
  return {
    mode: 'TEAM',
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    byePointsMode: 0,
    boardsPerTeam: 4,
    tieBreaks: [],
    ...overrides
  }
}

export function individualInput(
  participants: readonly StandingsParticipant[],
  rounds: readonly StandingsRound[],
  overrides: Partial<StandingsConfig> = {}
): StandingsInput {
  return {
    participants,
    rounds,
    config: individualConfig(overrides)
  }
}

export function teamInput(
  participants: readonly StandingsParticipant[],
  rounds: readonly StandingsRound[],
  overrides: Partial<StandingsConfig> = {}
): StandingsInput {
  return {
    participants,
    rounds,
    config: teamConfig(overrides)
  }
}

export function withTieBreaks(
  config: StandingsConfig,
  tieBreaks: readonly TieBreakCode[]
): StandingsConfig {
  return { ...config, tieBreaks }
}

export function standingsResult(
  input: StandingsInput,
  throughRound?: number | null
): StandingsResult {
  const outcome = calculateStandings(input, throughRound)

  if (!outcome.ok) {
    throw new Error(`${outcome.error.code}: ${outcome.error.message}`)
  }

  return outcome.result
}

export function rowOf(result: StandingsResult, entityId: string) {
  const row = result.rows.find((entry) => entry.entityId === entityId)

  if (row === undefined) {
    throw new Error(`missing standing row for ${entityId}`)
  }

  return row
}

export function tieBreakOf(
  result: StandingsResult,
  entityId: string,
  code: TieBreakCode
) {
  const row = rowOf(result, entityId)
  const value = row.tieBreaks.find((entry) => entry.code === code)

  if (value === undefined) {
    throw new Error(`missing tie-break ${code} for ${entityId}`)
  }

  return value
}

import type { SqliteDatabase } from '../db/connection'
import {
  listAllGameRows,
  listAllMatchRows,
  listRoundRows,
  listWarningRows,
  type GameRow,
  type MatchRow,
  type PairingWarningRow,
  type RoundRow
} from '../db/repositories/roundRepository'
import { listPlayers } from '../db/repositories/playerRepository'
import { listTeams } from '../db/repositories/teamRepository'
import { getTournament } from '../db/repositories/tournamentRepository'
import type {
  GameResult,
  MatchByeType,
  MatchOrigin,
  PlayerRecord,
  RoundStatus,
  TeamRecord,
  TournamentRecord
} from '../../shared/domain'
import type {
  StandingByeType,
  StandingsConfig,
  StandingsMatch,
  StandingsRound
} from '../../core/standings/types'
import type { MatchScoreInput } from '../../core/rounds/types'

export interface LoadedMatch {
  readonly row: MatchRow
  readonly games: readonly GameRow[]
}

export interface LoadedRound {
  readonly row: RoundRow
  readonly matches: readonly LoadedMatch[]
  readonly warnings: readonly PairingWarningRow[]
}

export interface LoadedTournament {
  readonly tournament: TournamentRecord
  readonly players: readonly PlayerRecord[]
  readonly teams: readonly TeamRecord[]
  readonly rounds: readonly LoadedRound[]
}

export function loadTournamentData(database: SqliteDatabase): LoadedTournament {
  const matchRows = listAllMatchRows(database)
  const gameRows = listAllGameRows(database)
  const gamesByMatch = new Map<string, GameRow[]>()

  for (const game of gameRows) {
    const list = gamesByMatch.get(game.match_id)

    if (list === undefined) {
      gamesByMatch.set(game.match_id, [game])
    } else {
      list.push(game)
    }
  }

  const matchesByRound = new Map<string, LoadedMatch[]>()

  for (const row of matchRows) {
    const match: LoadedMatch = {
      row,
      games: (gamesByMatch.get(row.id) ?? []).sort(
        (left, right) => left.board_number - right.board_number
      )
    }
    const list = matchesByRound.get(row.round_id)

    if (list === undefined) {
      matchesByRound.set(row.round_id, [match])
    } else {
      list.push(match)
    }
  }

  const rounds = listRoundRows(database).map<LoadedRound>((row) => ({
    row,
    matches: (matchesByRound.get(row.id) ?? []).sort(
      (left, right) => left.row.table_number - right.row.table_number
    ),
    warnings: listWarningRows(database, row.id)
  }))

  return {
    tournament: getTournament(database),
    players: listPlayers(database),
    teams: listTeams(database),
    rounds
  }
}

export function roundStatus(row: RoundRow): RoundStatus {
  return row.status as RoundStatus
}

export function matchByeType(row: MatchRow): MatchByeType {
  return row.bye_type as MatchByeType
}

export function matchOrigin(row: MatchRow): MatchOrigin {
  return row.origin as MatchOrigin
}

export function gameResult(row: GameRow): GameResult {
  return row.result as GameResult
}

function forfeitWinner(
  match: MatchRow,
  mode: 'INDIVIDUAL' | 'TEAM'
): string | undefined {
  if (match.bye_type !== 'FORFEIT') {
    return undefined
  }

  if (match.black_entity_id === null) {
    return match.white_entity_id
  }

  const white =
    mode === 'TEAM' ? match.white_board_pts_x2 : match.white_match_pts_x2
  const black =
    mode === 'TEAM' ? match.black_board_pts_x2 : match.black_match_pts_x2

  if (white > black) {
    return match.white_entity_id
  }

  if (black > white) {
    return match.black_entity_id
  }

  return undefined
}

/**
 * Adapts stored rows to the pure standings contract. Cached totals are never
 * trusted for byes or forfeits: the winner is read from the match shape.
 */
export function toStandingsMatch(
  match: LoadedMatch,
  mode: 'INDIVIDUAL' | 'TEAM'
): StandingsMatch {
  const byeType = match.row.bye_type as StandingByeType
  const winner = forfeitWinner(match.row, mode)
  const requestedByePointsX2 =
    match.row.bye_type === 'REQUESTED_BYE' &&
    match.row.origin === 'LATE_ENTRY'
      ? 0
      : undefined
  const base: StandingsMatch = {
    tableNumber: match.row.table_number,
    whiteEntityId: match.row.white_entity_id,
    blackEntityId: match.row.black_entity_id,
    byeType,
    ...(winner === undefined ? {} : { forfeitWinnerEntityId: winner }),
    ...(requestedByePointsX2 === undefined
      ? {}
      : { requestedByePointsX2 })
  }

  if (byeType !== 'NONE') {
    return base
  }

  if (mode === 'INDIVIDUAL') {
    return {
      ...base,
      result: (match.games[0]?.result as GameResult | undefined) ?? 'PENDING'
    }
  }

  return {
    ...base,
    games: match.games.map((game) => ({
      boardNumber: game.board_number,
      whitePlayerId: game.white_player_id,
      blackPlayerId: game.black_player_id,
      result: game.result as GameResult
    }))
  }
}

export function toStandingsRounds(
  rounds: readonly LoadedRound[],
  mode: 'INDIVIDUAL' | 'TEAM'
): StandingsRound[] {
  return rounds
    .filter((round) => round.row.status !== 'DRAFT')
    .sort((left, right) => left.row.round_number - right.row.round_number)
    .map((round) => ({
      roundNumber: round.row.round_number,
      matches: round.matches.map((match) => toStandingsMatch(match, mode))
    }))
}

export function toStandingsConfig(tournament: TournamentRecord): StandingsConfig {
  return {
    mode: tournament.mode,
    scoringGame: tournament.scoringGame,
    scoringMatch: tournament.scoringMatch,
    byePointsMode: tournament.byePointsMode,
    boardsPerTeam: tournament.boardsPerTeam,
    pairingSystem: tournament.pairingSystem,
    tieBreaks: tournament.tieBreaks
  }
}

export function toMatchScoreInput(
  tournament: TournamentRecord,
  match: LoadedMatch
): MatchScoreInput {
  return {
    mode: tournament.mode,
    byeType: matchByeType(match.row),
    whiteEntityId: match.row.white_entity_id,
    blackEntityId: match.row.black_entity_id,
    result: (match.games[0]?.result as GameResult | undefined) ?? 'PENDING',
    games: match.games.map((game) => ({
      boardNumber: game.board_number,
      whitePlayerId: game.white_player_id,
      blackPlayerId: game.black_player_id,
      result: game.result as GameResult
    })),
    forfeitWinnerEntityId: forfeitWinner(match.row, tournament.mode),
    requestedByePointsX2:
      match.row.bye_type === 'REQUESTED_BYE' &&
      match.row.origin === 'LATE_ENTRY'
        ? 0
        : undefined,
    byePointsMode: tournament.byePointsMode,
    boardsPerTeam: tournament.boardsPerTeam,
    scoringGame: tournament.scoringGame,
    scoringMatch: tournament.scoringMatch
  }
}

export function pendingGames(match: LoadedMatch): number {
  return match.games.filter((game) => game.result === 'PENDING').length
}

export function matchHasPending(match: LoadedMatch): boolean {
  if (match.row.bye_type !== 'NONE') {
    return false
  }

  if (match.games.length === 0) {
    return true
  }

  return match.games.some((game) => game.result === 'PENDING')
}

/**
 * Entry round derived from the participant creation timestamp: every round
 * already generated before the participant existed is implicitly skipped and
 * becomes a requested bye when the participant first enters.
 */
export function entryRoundFor(
  createdAt: string,
  rounds: readonly { readonly generated_at: string | null }[]
): number {
  const generatedBefore = rounds.filter(
    (round) => round.generated_at !== null && round.generated_at <= createdAt
  ).length

  return generatedBefore + 1
}

export function entitiesOf(match: LoadedMatch): string[] {
  return match.row.black_entity_id === null
    ? [match.row.white_entity_id]
    : [match.row.white_entity_id, match.row.black_entity_id]
}

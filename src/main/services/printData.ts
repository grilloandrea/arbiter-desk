import { loadTournamentData, gameResult, matchByeType, roundStatus, type LoadedTournament, type LoadedMatch } from './roundData'
import type { PrintSource, PrintSourceGame, PrintSourceMatch } from '../../core/print/types'
import type { MatchRow } from '../db/repositories/roundRepository'

function forfeitWinnerEntityId(
  row: MatchRow,
  mode: 'INDIVIDUAL' | 'TEAM'
): string | null {
  if (row.bye_type !== 'FORFEIT') {
    return null
  }

  if (row.black_entity_id === null) {
    return row.white_entity_id
  }

  const white =
    mode === 'TEAM' ? row.white_board_pts_x2 : row.white_match_pts_x2
  const black =
    mode === 'TEAM' ? row.black_board_pts_x2 : row.black_match_pts_x2

  if (white > black) {
    return row.white_entity_id
  }

  if (black > white) {
    return row.black_entity_id
  }

  return null
}

function toPrintMatch(
  match: LoadedMatch,
  mode: 'INDIVIDUAL' | 'TEAM'
): PrintSourceMatch {
  const games: PrintSourceGame[] = match.games.map((game) => ({
    boardNumber: game.board_number,
    whitePlayerId: game.white_player_id,
    blackPlayerId: game.black_player_id,
    result: gameResult(game)
  }))

  return {
    tableNumber: match.row.table_number,
    whiteEntityId: match.row.white_entity_id,
    blackEntityId: match.row.black_entity_id,
    byeType: matchByeType(match.row),
    origin: match.row.origin as PrintSourceMatch['origin'],
    result:
      mode === 'INDIVIDUAL'
        ? games[0]?.result ?? 'PENDING'
        : (games[0]?.result ?? 'PENDING'),
    games,
    forfeitWinnerEntityId: forfeitWinnerEntityId(match.row, mode),
    ...(match.row.bye_type === 'REQUESTED_BYE' &&
    match.row.origin === 'LATE_ENTRY'
      ? { requestedByePointsX2: 0 }
      : {}),
    isManual: match.row.is_manual === 1
  }
}

/**
 * Adapts one consistent database read to the pure print source contract.
 * The resulting object is captured once per print job and never refreshed.
 */
export function toPrintSource(
  context: LoadedTournament,
  generatedAt: string
): PrintSource {
  const mode = context.tournament.mode

  return {
    tournament: context.tournament,
    players: context.players,
    teams: context.teams,
    rounds: context.rounds
      .map((round) => ({
        roundNumber: round.row.round_number,
        status: roundStatus(round.row),
        matches: [...round.matches]
          .sort((left, right) => left.row.table_number - right.row.table_number)
          .map((match) => toPrintMatch(match, mode))
      }))
      .sort((left, right) => left.roundNumber - right.roundNumber),
    generatedAt
  }
}

export function loadPrintSource(database: Parameters<typeof loadTournamentData>[0]): PrintSource {
  return toPrintSource(loadTournamentData(database), new Date().toISOString())
}

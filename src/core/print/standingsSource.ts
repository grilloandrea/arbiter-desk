import { calculateStandings } from '../standings/standings'
import type {
  StandingsConfig,
  StandingsMatch,
  StandingsParticipant,
  StandingsRound
} from '../standings/types'
import type { StandingRowView } from '../../shared/domain'
import type { PrintSource, PrintSourceMatch } from './types'

export function toStandingsConfigFromTournament(tournament: PrintSource['tournament']): StandingsConfig {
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

export function toStandingsParticipantList(source: PrintSource): StandingsParticipant[] {
  if (source.tournament.mode === 'INDIVIDUAL') {
    return source.players
      .filter((player) => player.tpn !== null)
      .map((player) => ({
        id: player.id,
        tpn: player.tpn as number,
        displayName: `${player.lastName} ${player.firstName}`.trim()
      }))
      .sort((left, right) => left.tpn - right.tpn)
  }

  return source.teams
    .map((team) => ({ id: team.id, tpn: team.tpn, displayName: team.name }))
    .sort((left, right) => left.tpn - right.tpn)
}

export function toStandingsMatchFromPrint(
  match: PrintSourceMatch,
  mode: PrintSource['tournament']['mode']
): StandingsMatch {
  const base: StandingsMatch = {
    tableNumber: match.tableNumber,
    whiteEntityId: match.whiteEntityId,
    blackEntityId: match.blackEntityId,
    byeType: match.byeType,
    ...(match.forfeitWinnerEntityId === null
      ? {}
      : { forfeitWinnerEntityId: match.forfeitWinnerEntityId }),
    ...(match.requestedByePointsX2 === undefined
      ? {}
      : { requestedByePointsX2: match.requestedByePointsX2 })
  }

  if (match.byeType !== 'NONE') {
    return base
  }

  if (mode === 'INDIVIDUAL') {
    return { ...base, result: match.result }
  }

  return {
    ...base,
    games: match.games.map((game) => ({
      boardNumber: game.boardNumber,
      whitePlayerId: game.whitePlayerId,
      blackPlayerId: game.blackPlayerId,
      result: game.result
    }))
  }
}

export function includedStandingsRounds(
  source: PrintSource,
  throughRound: number | null
): StandingsRound[] {
  return source.rounds
    .filter((round) => round.status !== 'DRAFT')
    .filter((round) => throughRound === null || round.roundNumber <= throughRound)
    .sort((left, right) => left.roundNumber - right.roundNumber)
    .map((round) => ({
      roundNumber: round.roundNumber,
      matches: round.matches.map((match) =>
        toStandingsMatchFromPrint(match, source.tournament.mode)
      )
    }))
}

export function computeSourceStandings(
  source: PrintSource,
  throughRound: number | null
):
  | {
      readonly ok: true
      readonly rows: readonly StandingRowView[]
      readonly throughRound: number | null
      readonly warnings: readonly { readonly code: string; readonly message: string }[]
    }
  | {
      readonly ok: false
      readonly rows: readonly StandingRowView[]
      readonly throughRound: number | null
      readonly warnings: readonly { readonly code: string; readonly message: string }[]
    } {
  const rounds = includedStandingsRounds(source, throughRound)
  const outcome = calculateStandings(
    {
      participants: toStandingsParticipantList(source),
      rounds,
      config: toStandingsConfigFromTournament(source.tournament)
    },
    throughRound ?? undefined
  )

  if (!outcome.ok) {
    return {
      ok: false,
      rows: [],
      throughRound,
      warnings: [{ code: outcome.error.code, message: outcome.error.message }]
    }
  }

  const rows: StandingRowView[] = outcome.result.rows.map((row) => ({
    entityId: row.entityId,
    tpn: row.tpn,
    displayName: row.displayName,
    rank: row.rank,
    position: row.position,
    exAequo: row.exAequo,
    scoreX2: row.scoreX2,
    gamePointsX2: row.gamePointsX2,
    matchPointsX2: row.matchPointsX2,
    wins: row.overTheBoardWins,
    draws: row.overTheBoardDraws,
    losses: row.overTheBoardLosses,
    encounters: row.encounters.length,
    tieBreaks: row.tieBreaks.map((tieBreak) => ({
      code: tieBreak.code,
      value: tieBreak.value,
      scale: tieBreak.scale,
      applicable: tieBreak.applicable
    }))
  }))

  return {
    ok: true,
    rows,
    throughRound: outcome.result.lastIncludedRound,
    warnings: outcome.result.warnings.map((warning) => ({
      code: warning.code,
      message: warning.message
    }))
  }
}

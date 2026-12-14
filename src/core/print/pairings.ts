import { scoreMatch } from '../rounds/score'
import type { GameResult, MatchByeType } from '../../shared/domain'
import type {
  PrintDocumentMeta,
  PrintPairingGame,
  PrintPairingMatch,
  PrintPairingsDocument,
  PrintPairingsPage
} from '../../shared/print'
import { ALL_PRINT_FILTER, PRINT_DOCUMENT_LABELS } from '../../shared/print'
import {
  entityName,
  resolvePrintRound,
  type PrintSource,
  type PrintSourceMatch,
  type PrintSourceRound
} from './types'

export const PAIRINGS_PAGE_UNITS = 36

function roundMeta(
  source: PrintSource,
  round: PrintSourceRound,
  kind: 'PAIRINGS' | 'SCORESHEETS'
): PrintDocumentMeta {
  return {
    kind,
    tournamentName: source.tournament.name,
    mode: source.tournament.mode,
    pairingSystem: source.tournament.pairingSystem,
    tournamentStatus: source.tournament.status,
    boardsPerTeam: source.tournament.boardsPerTeam,
    tieBreaks: source.tournament.tieBreaks,
    categoryReferenceYear: source.tournament.categoryReferenceYear,
    roundNumber: round.roundNumber,
    roundStatus: round.status,
    throughRound: null,
    filter: ALL_PRINT_FILTER,
    filterLabel: PRINT_DOCUMENT_LABELS[kind],
    generatedAt: source.generatedAt,
    engineNote: 'ArbiterDesk · dati locali SQLite'
  }
}

function isByeType(byeType: MatchByeType): boolean {
  return byeType !== 'NONE'
}

function toPairingMatch(
  source: PrintSource,
  match: PrintSourceMatch
): PrintPairingMatch {
  const mode = source.tournament.mode
  const games: PrintPairingGame[] = match.games.map((game) => ({
    boardNumber: game.boardNumber,
    whiteName: entityName(source, game.whitePlayerId),
    blackName: entityName(source, game.blackPlayerId),
    result: game.result
  }))
  const result: GameResult | null =
    mode === 'INDIVIDUAL' && games.length > 0
      ? (match.games[0]?.result ?? 'PENDING')
      : null
  const score = scoreMatch({
    mode,
    byeType: match.byeType,
    whiteEntityId: match.whiteEntityId,
    blackEntityId: match.blackEntityId,
    result: match.result,
    games: match.games.map((game) => ({
      boardNumber: game.boardNumber,
      whitePlayerId: game.whitePlayerId,
      blackPlayerId: game.blackPlayerId,
      result: game.result
    })),
    forfeitWinnerEntityId: match.forfeitWinnerEntityId ?? undefined,
    requestedByePointsX2: match.requestedByePointsX2,
    byePointsMode: source.tournament.byePointsMode,
    boardsPerTeam: source.tournament.boardsPerTeam,
    scoringGame: source.tournament.scoringGame,
    scoringMatch: source.tournament.scoringMatch
  })

  return {
    tableNumber: match.tableNumber,
    whiteName: entityName(source, match.whiteEntityId) ?? match.whiteEntityId,
    blackName: entityName(source, match.blackEntityId),
    byeType: match.byeType,
    result,
    games,
    whiteMatchPointsX2: score.whiteMatchPointsX2,
    blackMatchPointsX2: score.blackMatchPointsX2,
    whiteBoardPointsX2: score.whiteBoardPointsX2,
    blackBoardPointsX2: score.blackBoardPointsX2,
    isManual: match.isManual
  }
}

function matchWeight(source: PrintSource, match: PrintSourceMatch): number {
  if (
    isByeType(match.byeType) ||
    source.tournament.mode === 'INDIVIDUAL' ||
    match.games.length === 0
  ) {
    return 2
  }

  return 2 + match.games.length
}

function paginateResolvedMatches(
  source: PrintSource,
  round: PrintSourceRound
): readonly (readonly PrintPairingMatch[])[] {
  const sorted = [...round.matches].sort(
    (left, right) => left.tableNumber - right.tableNumber
  )
  const pages: PrintPairingMatch[][] = []
  let current: PrintPairingMatch[] = []
  let used = 0

  for (const match of sorted) {
    const weight = matchWeight(source, match)

    if (
      current.length > 0 &&
      used + weight > PAIRINGS_PAGE_UNITS
    ) {
      pages.push(current)
      current = []
      used = 0
    }

    current.push(toPairingMatch(source, match))
    used += weight
  }

  if (current.length > 0 || pages.length === 0) {
    pages.push(current)
  }

  return pages
}

export function buildPairingsDocument(
  source: PrintSource,
  roundNumber?: number | null
): PrintPairingsDocument {
  const round = resolvePrintRound(source, roundNumber)
  const chunks = paginateResolvedMatches(source, round)
  const pages: PrintPairingsPage[] = chunks.map((matches, index) => ({
    pageNumber: index + 1,
    totalPages: chunks.length,
    matches
  }))

  return {
    kind: 'PAIRINGS',
    landscape: false,
    meta: roundMeta(source, round, 'PAIRINGS'),
    pages
  }
}

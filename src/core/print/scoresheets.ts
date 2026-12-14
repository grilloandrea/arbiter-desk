import type {
  PrintDocumentMeta,
  PrintScoreSheetBoard,
  PrintScoreSheetCard,
  PrintScoreSheetsDocument,
  PrintScoreSheetsPage
} from '../../shared/print'
import { ALL_PRINT_FILTER, PRINT_DOCUMENT_LABELS } from '../../shared/print'
import {
  entityName,
  resolvePrintRound,
  type PrintSource,
  type PrintSourceRound
} from './types'

export const SCORE_SHEET_INDIVIDUAL_PER_PAGE = 8
const SCORE_SHEET_CONTENT_HEIGHT_MM = 248
const SCORE_SHEET_INDIVIDUAL_CARD_HEIGHT_MM = 58
const SCORE_SHEET_TEAM_BASE_MM = 34
const SCORE_SHEET_TEAM_BOARD_MM = 5.5

export function scoreSheetCardHeightMm(
  isTeam: boolean,
  boards: number
): number {
  if (!isTeam) {
    return SCORE_SHEET_INDIVIDUAL_CARD_HEIGHT_MM
  }

  return SCORE_SHEET_TEAM_BASE_MM + boards * SCORE_SHEET_TEAM_BOARD_MM
}

export function scoreSheetCardsPerPage(isTeam: boolean, boards: number): number {
  if (!isTeam) {
    return SCORE_SHEET_INDIVIDUAL_PER_PAGE
  }

  const height = scoreSheetCardHeightMm(true, boards)
  return Math.max(
    1,
    Math.min(4, Math.floor(SCORE_SHEET_CONTENT_HEIGHT_MM / height))
  )
}

function roundMeta(
  source: PrintSource,
  round: PrintSourceRound
): PrintDocumentMeta {
  return {
    kind: 'SCORESHEETS',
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
    filterLabel: PRINT_DOCUMENT_LABELS.SCORESHEETS,
    generatedAt: source.generatedAt,
    engineNote: 'ArbiterDesk · dati locali SQLite'
  }
}

function buildCard(
  source: PrintSource,
  round: PrintSourceRound,
  tableNumber: number
): PrintScoreSheetCard | null {
  const match = round.matches.find(
    (entry) => entry.tableNumber === tableNumber
  )

  if (
    match === undefined ||
    match.byeType !== 'NONE' ||
    match.blackEntityId === null
  ) {
    return null
  }

  const isTeam = source.tournament.mode === 'TEAM'
  const boards: PrintScoreSheetBoard[] = isTeam
    ? [...match.games]
        .sort((left, right) => left.boardNumber - right.boardNumber)
        .map((game) => ({
          boardNumber: game.boardNumber,
          whiteName: entityName(source, game.whitePlayerId),
          blackName: entityName(source, game.blackPlayerId)
        }))
    : []

  return {
    tableNumber: match.tableNumber,
    roundNumber: round.roundNumber,
    whiteName: entityName(source, match.whiteEntityId) ?? match.whiteEntityId,
    blackName: entityName(source, match.blackEntityId) ?? match.blackEntityId,
    byeType: match.byeType,
    isTeam,
    boards
  }
}

export function buildScoreSheetsDocument(
  source: PrintSource,
  roundNumber?: number | null
): PrintScoreSheetsDocument {
  const round = resolvePrintRound(source, roundNumber)
  const tables = [...round.matches]
    .sort((left, right) => left.tableNumber - right.tableNumber)
    .map((match) => match.tableNumber)
  const cards: PrintScoreSheetCard[] = []

  for (const tableNumber of tables) {
    const card = buildCard(source, round, tableNumber)

    if (card !== null) {
      cards.push(card)
    }
  }

  const pages: PrintScoreSheetsPage[] = []

  if (cards.length === 0) {
    pages.push({ pageNumber: 1, totalPages: 1, cards: [] })
  } else {
    let index = 0

    while (index < cards.length) {
      const card = cards[index]
      const isTeam = card?.isTeam ?? false
      const boards = card?.boards.length ?? 0
      const perPage = scoreSheetCardsPerPage(isTeam, boards)

      if (!isTeam) {
        // Individual cards are laid out in two columns and fill complete rows.
        const chunk = cards.slice(index, index + perPage)
        pages.push({ pageNumber: pages.length + 1, totalPages: 0, cards: chunk })
        index += perPage
      } else {
        // Team cards can have different board counts; the first card of the
        // page determines a conservative chunk that always fits on one sheet.
        const chunk = cards.slice(index, index + perPage)
        pages.push({ pageNumber: pages.length + 1, totalPages: 0, cards: chunk })
        index += perPage
      }
    }
  }

  const total = pages.length

  return {
    kind: 'SCORESHEETS',
    landscape: false,
    meta: roundMeta(source, round),
    pages: pages.map((page) => ({ ...page, totalPages: total }))
  }
}

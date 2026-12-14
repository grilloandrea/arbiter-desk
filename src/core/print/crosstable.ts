import { scoreMatch } from '../rounds/score'
import type {
  PrintCrosstableCell,
  PrintCrosstableDocument,
  PrintCrosstableEncounter,
  PrintCrosstablePage,
  PrintCrosstableParticipant,
  PrintCrosstableRow,
  PrintDocumentMeta
} from '../../shared/print'
import { ALL_PRINT_FILTER, PRINT_DOCUMENT_LABELS } from '../../shared/print'
import type { GameResult } from '../../shared/domain'
import { computeSourceStandings } from './standingsSource'
import {
  type PrintSource,
  type PrintSourceMatch
} from './types'

export const CROSSTABLE_COLUMNS_PER_PAGE = 18
export const CROSSTABLE_ROWS_PER_PAGE = 14

export function formatHalfPoints(valueX2: number): string {
  if (valueX2 % 2 === 0) {
    return String(valueX2 / 2)
  }

  const whole = Math.floor(valueX2 / 2)
  const half = valueX2 % 2 === 1

  if (!half) {
    return String(whole)
  }

  return whole === 0 ? '½' : `${whole}½`
}

function individualResult(
  result: GameResult,
  rowIsWhite: boolean
): { label: string; pending: boolean } {
  switch (result) {
    case '1-0':
      return { label: rowIsWhite ? '1' : '0', pending: false }
    case '0-1':
      return { label: rowIsWhite ? '0' : '1', pending: false }
    case '1/2-1/2':
      return { label: '½', pending: false }
    case '1F-0F':
      return { label: rowIsWhite ? '1F' : '0F', pending: false }
    case '0F-1F':
      return { label: rowIsWhite ? '0F' : '1F', pending: false }
    case '0F-0F':
      return { label: '0F', pending: false }
    case 'PENDING':
    case 'BYE':
    default:
      return { label: '–', pending: true }
  }
}

interface EncounterBuildContext {
  readonly source: PrintSource
  readonly roundNumber: number
}

function encounterFor(
  context: EncounterBuildContext,
  match: PrintSourceMatch,
  rowId: string
): PrintCrosstableEncounter | null {
  const { source, roundNumber } = context
  const rowIsWhite = match.whiteEntityId === rowId
  const mode = source.tournament.mode

  if (mode === 'INDIVIDUAL') {
    const result: GameResult = match.games[0]?.result ?? match.result
    const mapped = individualResult(result, rowIsWhite)

    return {
      roundNumber,
      color: rowIsWhite ? 'W' : 'B',
      resultLabel: mapped.label,
      detail: null,
      pending: mapped.pending
    }
  }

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
  const whiteBoard = score.whiteBoardPointsX2
  const blackBoard = score.blackBoardPointsX2
  const whiteMatch = score.whiteMatchPointsX2
  const blackMatch = score.blackMatchPointsX2
  const ownBoard = rowIsWhite ? whiteBoard : blackBoard
  const oppBoard = rowIsWhite ? blackBoard : whiteBoard
  const ownMatch = rowIsWhite ? whiteMatch : blackMatch
  const pending = score.pending && match.byeType === 'NONE'

  return {
    roundNumber,
    color:
      match.byeType === 'NONE' ? (rowIsWhite ? 'HOME' : 'AWAY') : null,
    resultLabel: pending ? '–' : formatHalfPoints(ownMatch),
    detail: pending
      ? null
      : `${formatHalfPoints(ownBoard)}–${formatHalfPoints(oppBoard)}`,
    pending
  }
}

function crosstableMeta(source: PrintSource): PrintDocumentMeta {
  return {
    kind: 'CROSSTABLE',
    tournamentName: source.tournament.name,
    mode: source.tournament.mode,
    pairingSystem: source.tournament.pairingSystem,
    tournamentStatus: source.tournament.status,
    boardsPerTeam: source.tournament.boardsPerTeam,
    tieBreaks: source.tournament.tieBreaks,
    categoryReferenceYear: source.tournament.categoryReferenceYear,
    roundNumber: null,
    roundStatus: null,
    throughRound: null,
    filter: ALL_PRINT_FILTER,
    filterLabel: PRINT_DOCUMENT_LABELS.CROSSTABLE,
    generatedAt: source.generatedAt,
    engineNote: 'ArbiterDesk · dati locali SQLite'
  }
}

export function buildCrosstableDocument(source: PrintSource): PrintCrosstableDocument {
  const standings = computeSourceStandings(source, null)
  const participants: PrintCrosstableParticipant[] =
    standings.rows.length > 0
      ? standings.rows.map((row) => ({
          entityId: row.entityId,
          tpn: row.tpn,
          name: row.displayName,
          rank: row.rank,
          position: row.position
        }))
      : (source.tournament.mode === 'INDIVIDUAL'
          ? source.players
              .filter((player) => player.tpn !== null)
              .map((player) => ({
                entityId: player.id,
                tpn: player.tpn as number,
                name: `${player.lastName} ${player.firstName}`.trim(),
                rank: null,
                position: null
              }))
          : source.teams.map((team) => ({
              entityId: team.id,
              tpn: team.tpn,
              name: team.name,
              rank: null,
              position: null
            }))
        ).sort((left, right) => left.tpn - right.tpn)

  const encounters = new Map<string, PrintCrosstableEncounter[]>()
  const addEncounter = (rowId: string, otherId: string, encounter: PrintCrosstableEncounter): void => {
    if (rowId === otherId) {
      return
    }

    const key = `${rowId}|${otherId}`
    const list = encounters.get(key)

    if (list === undefined) {
      encounters.set(key, [encounter])
    } else {
      list.push(encounter)
    }
  }
  const rounds = [...source.rounds]
    .filter((round) => round.status !== 'DRAFT')
    .sort((left, right) => left.roundNumber - right.roundNumber)

  for (const round of rounds) {
    const matches = [...round.matches].sort(
      (left, right) => left.tableNumber - right.tableNumber
    )

    for (const match of matches) {
      if (match.blackEntityId === null) {
        continue
      }

      const whiteEncounter = encounterFor(
        { source, roundNumber: round.roundNumber },
        match,
        match.whiteEntityId
      )
      const blackEncounter = encounterFor(
        { source, roundNumber: round.roundNumber },
        match,
        match.blackEntityId
      )

      if (whiteEncounter !== null) {
        addEncounter(match.whiteEntityId, match.blackEntityId, whiteEncounter)
      }

      if (blackEncounter !== null) {
        addEncounter(match.blackEntityId, match.whiteEntityId, blackEncounter)
      }
    }
  }

  for (const list of encounters.values()) {
    list.sort((left, right) => left.roundNumber - right.roundNumber)
  }

  const participantCount = participants.length
  const columnPages = Math.max(
    1,
    Math.ceil(participantCount / CROSSTABLE_COLUMNS_PER_PAGE)
  )
  const rowPages = Math.max(1, Math.ceil(participantCount / CROSSTABLE_ROWS_PER_PAGE))
  const pages: PrintCrosstablePage[] = []

  for (let columnPage = 0; columnPage < columnPages; columnPage += 1) {
    const columns = participants.slice(
      columnPage * CROSSTABLE_COLUMNS_PER_PAGE,
      (columnPage + 1) * CROSSTABLE_COLUMNS_PER_PAGE
    )

    for (let rowPage = 0; rowPage < rowPages; rowPage += 1) {
      const rowParticipants = participants.slice(
        rowPage * CROSSTABLE_ROWS_PER_PAGE,
        (rowPage + 1) * CROSSTABLE_ROWS_PER_PAGE
      )
      const rows: PrintCrosstableRow[] = rowParticipants.map((rowParticipant) => {
        const cells: (PrintCrosstableCell | null)[] = columns.map((column) => {
          if (column.entityId === rowParticipant.entityId) {
            return null
          }

          const list = encounters.get(`${rowParticipant.entityId}|${column.entityId}`)

          return list === undefined || list.length === 0
            ? null
            : { encounters: list }
        })

        return {
          participant: rowParticipant,
          cells
        }
      })

      pages.push({
        pageNumber: 0,
        totalPages: 0,
        columnPage: columnPage + 1,
        columnPages,
        rowPage: rowPage + 1,
        rowPages,
        columns,
        rows
      })
    }
  }

  const total = pages.length

  return {
    kind: 'CROSSTABLE',
    landscape: true,
    meta: crosstableMeta(source),
    participants,
    pages: pages.map((page, index) => ({
      ...page,
      pageNumber: index + 1,
      totalPages: total
    }))
  }
}

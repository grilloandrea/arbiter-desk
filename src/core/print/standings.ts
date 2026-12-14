import type {
  PrintDocumentMeta,
  PrintFilter,
  PrintStandingRow,
  PrintStandingsDocument,
  PrintStandingsPage
} from '../../shared/print'
import {
  describePrintFilter,
  matchesPrintFilter,
  normalizePrintFilter
} from './filters'
import { computeSourceStandings } from './standingsSource'
import type { PrintSource } from './types'

export const STANDINGS_ROWS_PER_PAGE = 16

export function buildStandingsDocument(
  source: PrintSource,
  requestedFilter?: PrintFilter
): PrintStandingsDocument {
  const filter = normalizePrintFilter(requestedFilter)
  const referenceYear = source.tournament.categoryReferenceYear
  const filterLabel = describePrintFilter(filter, referenceYear)
  const computed = computeSourceStandings(source, null)
  const playersById = new Map(source.players.map((player) => [player.id, player]))
  const teamsById = new Map(source.teams.map((team) => [team.id, team]))
  const filtered: PrintStandingRow[] = []
  let filterPosition = 0

  for (const row of computed.rows) {
    const player = playersById.get(row.entityId)
    const team = teamsById.get(row.entityId)
    const subject =
      source.tournament.mode === 'INDIVIDUAL'
        ? {
            gender: player?.gender ?? null,
            birthYear: player?.birthYear ?? null,
            elo:
              player === undefined
                ? null
                : player.eloFide > 0
                  ? player.eloFide
                  : player.eloFsi > 0
                    ? player.eloFsi
                    : null
          }
        : {
            gender: null,
            birthYear: null,
            elo: team !== undefined && team.averageElo > 0 ? team.averageElo : null
          }

    if (!matchesPrintFilter(subject, filter, referenceYear)) {
      continue
    }

    filterPosition += 1
    filtered.push({
      entityId: row.entityId,
      absolutePosition: row.position,
      absoluteRank: row.rank,
      exAequo: row.exAequo,
      filterPosition: filter.kind === 'ALL' ? null : filterPosition,
      tpn: row.tpn,
      name: row.displayName,
      scoreX2: row.scoreX2,
      gamePointsX2: row.gamePointsX2,
      matchPointsX2: row.matchPointsX2,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      tieBreaks: row.tieBreaks
    })
  }

  const pages: PrintStandingsPage[] = []
  const chunks: PrintStandingRow[][] =
    filtered.length === 0 ? [[]] : []

  for (let index = 0; index < filtered.length; index += STANDINGS_ROWS_PER_PAGE) {
    chunks.push(filtered.slice(index, index + STANDINGS_ROWS_PER_PAGE))
  }

  chunks.forEach((chunk, index) => {
    pages.push({
      pageNumber: index + 1,
      totalPages: chunks.length,
      rows: chunk
    })
  })

  const meta: PrintDocumentMeta = {
    kind: 'STANDINGS',
    tournamentName: source.tournament.name,
    mode: source.tournament.mode,
    pairingSystem: source.tournament.pairingSystem,
    tournamentStatus: source.tournament.status,
    boardsPerTeam: source.tournament.boardsPerTeam,
    tieBreaks: source.tournament.tieBreaks,
    categoryReferenceYear: referenceYear,
    roundNumber: null,
    roundStatus: null,
    throughRound: computed.throughRound,
    filter,
    filterLabel,
    generatedAt: source.generatedAt,
    engineNote: `${source.tournament.tiebreakRuleset} · valori esatti`
  }

  return {
    kind: 'STANDINGS',
    landscape: false,
    meta,
    filter,
    filterLabel,
    totalParticipants: computed.rows.length,
    pages
  }
}

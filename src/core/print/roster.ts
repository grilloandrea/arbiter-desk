import type {
  PrintDocumentMeta,
  PrintFilter,
  PrintRosterDocument,
  PrintRosterPage,
  PrintRosterRow
} from '../../shared/print'
import {
  ageGroupLabel,
  describePrintFilter,
  matchesPrintFilter,
  normalizePrintFilter
} from './filters'
import {
  playerDisplayName,
  type PrintSource
} from './types'

export const ROSTER_ROWS_PER_PAGE = 16

function paginate<T>(rows: readonly T[], perPage: number): readonly T[][] {
  if (rows.length === 0) {
    return [[]]
  }

  const pages: T[][] = []

  for (let index = 0; index < rows.length; index += perPage) {
    pages.push(rows.slice(index, index + perPage))
  }

  return pages
}

function rosterMeta(
  source: PrintSource,
  filter: PrintFilter
): PrintDocumentMeta {
  return {
    kind: 'ROSTER',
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
    filter,
    filterLabel: describePrintFilter(
      filter,
      source.tournament.categoryReferenceYear
    ),
    generatedAt: source.generatedAt,
    engineNote: 'ArbiterDesk · dati locali SQLite'
  }
}

export function buildRosterDocument(
  source: PrintSource,
  requestedFilter?: PrintFilter
): PrintRosterDocument {
  const filter = normalizePrintFilter(requestedFilter)
  const referenceYear = source.tournament.categoryReferenceYear
  const teamsById = new Map(source.teams.map((team) => [team.id, team]))
  const rows: PrintRosterRow[] = []

  if (source.tournament.mode === 'INDIVIDUAL') {
    const players = [...source.players].sort((left, right) => {
      const leftTpn = left.tpn ?? Number.MAX_SAFE_INTEGER
      const rightTpn = right.tpn ?? Number.MAX_SAFE_INTEGER

      if (leftTpn !== rightTpn) {
        return leftTpn - rightTpn
      }

      return playerDisplayName(left).localeCompare(playerDisplayName(right), 'it')
    })

    for (const player of players) {
      const team = player.teamId === null ? undefined : teamsById.get(player.teamId)
      const elo =
        player.eloFide > 0 ? player.eloFide : player.eloFsi > 0 ? player.eloFsi : null
      const row: PrintRosterRow = {
        tpn: player.tpn,
        name: playerDisplayName(player),
        titleCategory: player.titleCategory,
        federation: player.federation,
        elo,
        eloSource:
          player.eloFide > 0 ? 'FIDE' : player.eloFsi > 0 ? 'FSI' : null,
        teamName: team?.name ?? null,
        club: team?.club ?? null,
        ageGroup: ageGroupLabel(player.birthYear, referenceYear),
        birthYear: player.birthYear,
        gender: player.gender,
        isActive: player.isActive,
        isWithdrawn: team?.isWithdrawn ?? false,
        teamTpn: team?.tpn ?? null,
        rosterOrder: player.rosterOrder
      }

      if (
        matchesPrintFilter(
          { gender: player.gender, birthYear: player.birthYear, elo },
          filter,
          referenceYear
        )
      ) {
        rows.push(row)
      }
    }
  } else {
    const teams = [...source.teams].sort((left, right) => left.tpn - right.tpn)

    for (const team of teams) {
      const players = source.players
        .filter((player) => player.teamId === team.id)
        .sort((left, right) => {
          const leftOrder = left.rosterOrder ?? Number.MAX_SAFE_INTEGER
          const rightOrder = right.rosterOrder ?? Number.MAX_SAFE_INTEGER

          if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder
          }

          return playerDisplayName(left).localeCompare(playerDisplayName(right), 'it')
        })

      for (const player of players) {
        const elo =
          player.eloFide > 0 ? player.eloFide : player.eloFsi > 0 ? player.eloFsi : null
        const row: PrintRosterRow = {
          tpn: team.tpn,
          name: playerDisplayName(player),
          titleCategory: player.titleCategory,
          federation: player.federation,
          elo,
          eloSource:
            player.eloFide > 0 ? 'FIDE' : player.eloFsi > 0 ? 'FSI' : null,
          teamName: team.name,
          club: team.club,
          ageGroup: ageGroupLabel(player.birthYear, referenceYear),
          birthYear: player.birthYear,
          gender: player.gender,
          isActive: player.isActive,
          isWithdrawn: team.isWithdrawn,
          teamTpn: team.tpn,
          rosterOrder: player.rosterOrder
        }

        if (
          matchesPrintFilter(
            { gender: player.gender, birthYear: player.birthYear, elo },
            filter,
            referenceYear
          )
        ) {
          rows.push(row)
        }
      }
    }
  }

  const chunks = paginate(rows, ROSTER_ROWS_PER_PAGE)
  const pages: PrintRosterPage[] = chunks.map((chunk, index) => ({
    pageNumber: index + 1,
    totalPages: chunks.length,
    rows: chunk
  }))

  return {
    kind: 'ROSTER',
    landscape: false,
    meta: rosterMeta(source, filter),
    totalRows: rows.length,
    pages
  }
}

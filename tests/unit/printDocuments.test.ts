import { describe, expect, it } from 'vitest'
import type {
  PlayerRecord,
  TeamRecord,
  TournamentRecord
} from '../../src/shared/domain'
import type { PrintFilter } from '../../src/shared/print'
import {
  ageGroupLabel,
  buildCrosstableDocument,
  buildPairingsDocument,
  buildPrintDocument,
  buildRosterDocument,
  buildScoreSheetsDocument,
  buildStandingsDocument,
  CROSSTABLE_COLUMNS_PER_PAGE,
  CROSSTABLE_ROWS_PER_PAGE,
  describePrintFilter,
  matchesPrintFilter,
  PrintBuildError,
  ROSTER_ROWS_PER_PAGE,
  scoreSheetCardsPerPage,
  STANDINGS_ROWS_PER_PAGE,
  suggestedPdfFileName,
  type PrintSource,
  type PrintSourceMatch,
  type PrintSourceRound
} from '../../src/core/print'

const GENERATED_AT = '2026-12-14T10:00:00.000Z'

function tournament(overrides: Partial<TournamentRecord> = {}): TournamentRecord {
  return {
    id: 'tour-1',
    name: 'Torneo di Prova — Città di Lungonome',
    mode: 'INDIVIDUAL',
    pairingSystem: 'SWISS',
    pairingRuleset: 'CUSTOM_WEIGHTED_SWISS_V1',
    tiebreakRuleset: 'SIMPLIFIED_C07_V1',
    roundRobinCycles: 1,
    totalRounds: 5,
    boardsPerTeam: 4,
    enforceBoardOrder: true,
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    initialRankingRule: 'FIDE_FSI',
    initialSeed: null,
    initialColor: 'W',
    tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
    byePointsMode: 0,
    categoryReferenceYear: 2026,
    status: 'ACTIVE',
    revision: 12,
    createdAt: GENERATED_AT,
    updatedAt: GENERATED_AT,
    ...overrides
  }
}

function player(
  id: string,
  tpn: number,
  lastName: string,
  firstName: string,
  overrides: Partial<PlayerRecord> = {}
): PlayerRecord {
  return {
    id,
    tournamentId: 'tour-1',
    teamId: null,
    tpn,
    rosterOrder: null,
    firstName,
    lastName,
    gender: 'M',
    birthYear: 1990,
    titleCategory: 'NC',
    eloFide: 1800,
    eloFsi: 0,
    federation: 'ITA',
    fideId: null,
    isActive: true,
    pausedRounds: [],
    createdAt: GENERATED_AT,
    updatedAt: GENERATED_AT,
    ...overrides
  }
}

function individualMatch(
  tableNumber: number,
  whiteEntityId: string,
  blackEntityId: string | null,
  result: PrintSourceMatch['result'],
  overrides: Partial<PrintSourceMatch> = {}
): PrintSourceMatch {
  return {
    tableNumber,
    whiteEntityId,
    blackEntityId,
    byeType: 'NONE',
    origin: 'ENGINE',
    result,
    games:
      blackEntityId === null
        ? []
        : [
            {
              boardNumber: 1,
              whitePlayerId: whiteEntityId,
              blackPlayerId: blackEntityId,
              result
            }
          ],
    forfeitWinnerEntityId: null,
    isManual: false,
    ...overrides
  }
}

function individualSource(): PrintSource {
  const players = [
    player('p1', 1, 'Della Valle-Lunghissima', 'Alessandra Maria', {
      gender: 'F',
      birthYear: 2012,
      eloFide: 1900,
      eloFsi: 1890,
      titleCategory: 'CM',
      teamId: 'club-1'
    }),
    player('p2', 2, 'Bianchi', 'Bruno', {
      gender: 'M',
      birthYear: 2008,
      eloFide: 2100,
      eloFsi: 2050,
      titleCategory: 'FM'
    }),
    player('p3', 3, 'Verdi', 'Carla', {
      gender: 'F',
      birthYear: 1960,
      eloFide: 0,
      eloFsi: 1600,
      titleCategory: '1N'
    }),
    player('p4', 4, 'Neri', 'Dario', {
      gender: 'M',
      birthYear: 2010,
      eloFide: 1450,
      eloFsi: 0
    })
  ]
  const teams: TeamRecord[] = [
    {
      id: 'club-1',
      tournamentId: 'tour-1',
      tpn: 1,
      name: 'Circolo Scacchi Aurora',
      club: 'Aurora',
      averageElo: 1900,
      averageEloSum: 1900,
      averageEloCount: 1,
      isWithdrawn: false,
      pausedRounds: [],
      createdAt: GENERATED_AT
    }
  ]
  const rounds: PrintSourceRound[] = [
    {
      roundNumber: 1,
      status: 'PUBLISHED',
      matches: [
        individualMatch(1, 'p1', 'p2', '1-0'),
        individualMatch(2, 'p3', 'p4', '1/2-1/2')
      ]
    },
    {
      roundNumber: 2,
      status: 'COMPLETED',
      matches: [
        individualMatch(1, 'p1', 'p3', '1/2-1/2'),
        individualMatch(2, 'p2', 'p4', '1-0')
      ]
    },
    {
      roundNumber: 3,
      status: 'DRAFT',
      matches: [individualMatch(1, 'p1', 'p4', 'PENDING')]
    }
  ]

  return {
    tournament: tournament(),
    players,
    teams,
    rounds,
    generatedAt: GENERATED_AT
  }
}

function teamSource(boards = 20): PrintSource {
  const teamA: TeamRecord = {
    id: 'ta',
    tournamentId: 'tour-t',
    tpn: 1,
    name: 'Scacchistica Aurora Grandissima',
    club: 'Aurora',
    averageElo: 2050,
    averageEloSum: 2050 * boards,
    averageEloCount: boards,
    isWithdrawn: false,
    pausedRounds: [],
    createdAt: GENERATED_AT
  }
  const teamB: TeamRecord = {
    id: 'tb',
    tournamentId: 'tour-t',
    tpn: 2,
    name: 'Circolo Nero',
    club: 'Nero',
    averageElo: 1980,
    averageEloSum: 1980 * boards,
    averageEloCount: boards,
    isWithdrawn: false,
    pausedRounds: [],
    createdAt: GENERATED_AT
  }
  const players: PlayerRecord[] = []

  for (let index = 1; index <= boards; index += 1) {
    players.push(
      player(`a${index}`, 0, `Giocatore Casa ${index} Cognome Molto Lungo`, 'Nome', {
        tpn: null,
        teamId: 'ta',
        rosterOrder: index,
        gender: index === 1 ? 'F' : 'M',
        birthYear: index === 2 ? 1960 : 2009,
        eloFide: 2200 - index
      }),
      player(`b${index}`, 0, `Giocatore Ospite ${index}`, 'Nome', {
        tpn: null,
        teamId: 'tb',
        rosterOrder: index,
        gender: 'M',
        birthYear: 1995,
        eloFide: 2100 - index
      })
    )
  }

  const gamesRound1 = Array.from({ length: boards }, (_, offset) => {
    const boardNumber = offset + 1
    const aId = `a${boardNumber}`
    const bId = `b${boardNumber}`
    const homeWhite = boardNumber % 2 === 1
    let result: PrintSourceMatch['result'] = '1-0'

    if (boardNumber === 2) {
      result = '1/2-1/2'
    } else if (!homeWhite) {
      result = '0-1'
    }

    return {
      boardNumber,
      whitePlayerId: homeWhite ? aId : bId,
      blackPlayerId: homeWhite ? bId : aId,
      result
    }
  })
  const gamesRound2 = Array.from({ length: boards }, (_, offset) => {
    const boardNumber = offset + 1
    const aId = `a${boardNumber}`
    const bId = `b${boardNumber}`
    const homeWhite = boardNumber % 2 === 1
    const result: PrintSourceMatch['result'] = homeWhite ? '1-0' : '0-1'
    return {
      boardNumber,
      whitePlayerId: homeWhite ? bId : aId,
      blackPlayerId: homeWhite ? aId : bId,
      result
    }
  })
  const rounds: PrintSourceRound[] = [
    {
      roundNumber: 1,
      status: 'PUBLISHED',
      matches: [
        {
          tableNumber: 1,
          whiteEntityId: 'ta',
          blackEntityId: 'tb',
          byeType: 'NONE',
          origin: 'ENGINE',
          result: 'PENDING',
          games: gamesRound1,
          forfeitWinnerEntityId: null,
          isManual: false
        }
      ]
    },
    {
      roundNumber: 2,
      status: 'COMPLETED',
      matches: [
        {
          tableNumber: 1,
          whiteEntityId: 'tb',
          blackEntityId: 'ta',
          byeType: 'NONE',
          origin: 'ENGINE',
          result: 'PENDING',
          games: gamesRound2,
          forfeitWinnerEntityId: null,
          isManual: false
        }
      ]
    }
  ]

  return {
    tournament: tournament({
      id: 'tour-t',
      name: 'Campionato a Squadre',
      mode: 'TEAM',
      boardsPerTeam: boards,
      totalRounds: 1
    }),
    players,
    teams: [teamA, teamB],
    rounds,
    generatedAt: GENERATED_AT
  }
}

function allDrawsSource(count = 4): PrintSource {
  const players: PlayerRecord[] = []
  for (let index = 1; index <= count; index += 1) {
    players.push(player(`p${index}`, index, `Pari${index}`, 'Giocatore'))
  }
  const rounds: PrintSourceRound[] = []
  const roundCount = Math.floor(count / 2)
  for (let round = 1; round <= roundCount; round += 1) {
    const matches: PrintSourceMatch[] = []
    for (let table = 1; table <= Math.floor(count / 2); table += 1) {
      const white = ((round + table) % count) + 1
      const black = ((round + table + Math.floor(count / 2)) % count) + 1
      matches.push(individualMatch(table, `p${white}`, `p${black}`, '1/2-1/2'))
    }
    rounds.push({ roundNumber: round, status: 'COMPLETED', matches })
  }
  return {
    tournament: tournament(),
    players,
    teams: [],
    rounds,
    generatedAt: GENERATED_AT
  }
}

function manyPlayersSource(count: number): PrintSource {
  const players: PlayerRecord[] = []
  for (let index = 1; index <= count; index += 1) {
    players.push(
      player(`p${index}`, index, `Cognome Molto Lungo Numero ${index}`, 'Nome', {
        eloFide: 2400 - index,
        gender: index % 2 === 0 ? 'F' : 'M',
        birthYear: 1980 + (index % 30)
      })
    )
  }
  const matches: PrintSourceMatch[] = []
  for (let index = 1; index < count; index += 2) {
    matches.push(
      individualMatch(
        Math.floor(index / 2) + 1,
        `p${index}`,
        `p${index + 1}`,
        index % 4 === 1 ? '1-0' : '0-1'
      )
    )
  }
  if (count % 2 === 1) {
    matches.push(
      individualMatch(
        matches.length + 1,
        `p${count}`,
        null,
        'BYE',
        { byeType: 'PAIRING_BYE' }
      )
    )
  }
  return {
    tournament: tournament({ totalRounds: Math.max(1, Math.floor(count / 2)) }),
    players,
    teams: [],
    rounds: [{ roundNumber: 1, status: 'COMPLETED', matches }],
    generatedAt: GENERATED_AT
  }
}

describe('print filters and age categories', () => {
  it('computes age groups and Under/Over year categories from the reference year', () => {
    expect(ageGroupLabel(2012, 2026)).toBe('U14')
    expect(ageGroupLabel(2008, 2026)).toBe('U18')
    expect(ageGroupLabel(1980, 2026)).toBe('Senior')
    expect(ageGroupLabel(1970, 2026)).toBe('Over 50')
    expect(ageGroupLabel(1950, 2026)).toBe('Over 65')
    expect(ageGroupLabel(null, 2026)).toBe('—')
    expect(ageGroupLabel(2012, null)).toBe('—')

    const subject = { gender: 'F' as const, birthYear: 2010, elo: 1720 }
    expect(matchesPrintFilter(subject, { kind: 'FEMALE' }, 2026)).toBe(true)
    expect(matchesPrintFilter(subject, { kind: 'UNDER', ageLimit: 16 }, 2026)).toBe(true)
    expect(matchesPrintFilter(subject, { kind: 'UNDER', ageLimit: 14 }, 2026)).toBe(false)
    expect(matchesPrintFilter(subject, { kind: 'OVER', ageLimit: 50 }, 2026)).toBe(false)
    expect(
      matchesPrintFilter({ ...subject, birthYear: 1976 }, { kind: 'OVER', ageLimit: 50 }, 2026)
    ).toBe(true)
    expect(
      matchesPrintFilter(subject, { kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 }, 2026)
    ).toBe(false)
    expect(
      matchesPrintFilter(subject, { kind: 'ELO_BAND', eloMin: 1600, eloMax: 1799 }, 2026)
    ).toBe(true)
    expect(matchesPrintFilter({ ...subject, elo: null }, { kind: 'ELO_BAND', eloMin: 0 }, 2026)).toBe(
      false
    )
  })

  it('describes filters for document headers', () => {
    expect(describePrintFilter({ kind: 'ALL' }, 2026)).toBe('Tutti i partecipanti')
    expect(describePrintFilter({ kind: 'FEMALE' }, 2026)).toBe('Femminile')
    expect(describePrintFilter({ kind: 'UNDER', ageLimit: 18 }, 2026)).toBe('Under 18')
    expect(describePrintFilter({ kind: 'OVER', ageLimit: 50 }, 2026)).toBe('Over 50')
    expect(describePrintFilter({ kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 }, 2026)).toBe(
      'Elo 1800–2099'
    )
    expect(describePrintFilter({ kind: 'ELO_BAND', eloMin: 2400, eloMax: null }, 2026)).toBe(
      'Elo ≥ 2400'
    )
  })
})

describe('roster document', () => {
  it('includes TPN, title, federation, Elo fallback, team/club and age band', () => {
    const source = individualSource()
    const document = buildRosterDocument(source)
    const rows = document.pages.flatMap((page) => page.rows)
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({
      tpn: 1,
      name: 'Della Valle-Lunghissima Alessandra Maria',
      titleCategory: 'CM',
      federation: 'ITA',
      elo: 1900,
      eloSource: 'FIDE',
      teamName: 'Circolo Scacchi Aurora',
      club: 'Aurora',
      ageGroup: 'U14'
    })
    expect(rows[2]?.elo).toBe(1600)
    expect(rows[2]?.eloSource).toBe('FSI')
    expect(rows[2]?.ageGroup).toBe('Over 65')
    expect(rows[3]?.elo).toBe(1450)
  })

  it('applies quick filters without changing row identity', () => {
    const source = individualSource()
    const female = buildRosterDocument(source, { kind: 'FEMALE' })
    expect(female.pages.flatMap((page) => page.rows).map((row) => row.tpn)).toEqual([1, 3])
    expect(female.meta.filterLabel).toBe('Femminile')

    const under18 = buildRosterDocument(source, { kind: 'UNDER', ageLimit: 18 })
    expect(under18.pages.flatMap((page) => page.rows).map((row) => row.tpn)).toEqual([
      1, 2, 4
    ])

    const over50 = buildRosterDocument(source, { kind: 'OVER', ageLimit: 50 })
    expect(over50.pages.flatMap((page) => page.rows).map((row) => row.tpn)).toEqual([3])

    const elo = buildRosterDocument(source, {
      kind: 'ELO_BAND',
      eloMin: 1400,
      eloMax: 1799
    })
    expect(elo.pages.flatMap((page) => page.rows).map((row) => row.tpn)).toEqual([3, 4])

    const missingRef = buildRosterDocument(
      { ...source, tournament: { ...source.tournament, categoryReferenceYear: null } },
      { kind: 'UNDER', ageLimit: 18 }
    )
    expect(missingRef.pages.flatMap((page) => page.rows)).toHaveLength(0)
  })

  it('paginates long lists and never truncates names', () => {
    const source = manyPlayersSource(37)
    const document = buildRosterDocument(source)
    expect(document.totalRows).toBe(37)
    expect(document.pages.map((page) => page.rows.length)).toEqual([
      ROSTER_ROWS_PER_PAGE,
      ROSTER_ROWS_PER_PAGE,
      5
    ])
    expect(document.pages[0]?.rows[0]?.name).toBe('Cognome Molto Lungo Numero 1 Nome')
    expect(document.pages[2]?.rows[4]?.tpn).toBe(37)
  })

  it('lists team rosters with team TPN, roster order and club', () => {
    const source = teamSource(4)
    const document = buildRosterDocument(source)
    const rows = document.pages.flatMap((page) => page.rows)
    expect(rows).toHaveLength(8)
    expect(rows[0]).toMatchObject({
      tpn: 1,
      teamName: 'Scacchistica Aurora Grandissima',
      club: 'Aurora',
      teamTpn: 1,
      rosterOrder: 1
    })
    const filtered = buildRosterDocument(source, { kind: 'FEMALE' })
    expect(filtered.pages.flatMap((page) => page.rows)).toHaveLength(1)
  })
})

describe('pairings and score sheets', () => {
  it('builds individual pairings with all matches and paginates many tables', () => {
    const source = individualSource()
    const document = buildPairingsDocument(source, 1)
    expect(document.meta.roundNumber).toBe(1)
    expect(document.pages[0]?.matches).toHaveLength(2)
    expect(document.pages[0]?.matches[0]).toMatchObject({
      tableNumber: 1,
      whiteName: 'Della Valle-Lunghissima Alessandra Maria',
      blackName: 'Bianchi Bruno',
      result: '1-0'
    })

    const many = manyPlayersSource(40)
    const paginated = buildPairingsDocument(many, 1)
    expect(paginated.pages.length).toBeGreaterThan(1)
    expect(paginated.pages.flatMap((page) => page.matches)).toHaveLength(20)
    expect(paginated.pages[0]?.matches.length).toBeLessThan(20)
  })

  it('keeps a 20-board team match intact and prints every board', () => {
    const source = teamSource(20)
    const document = buildPairingsDocument(source, 1)
    const match = document.pages[0]?.matches[0]
    expect(match?.games).toHaveLength(20)
    expect(match?.whiteName).toBe('Scacchistica Aurora Grandissima')
    expect(match?.blackName).toBe('Circolo Nero')
    expect(match?.whiteBoardPointsX2).toBe(39)
    expect(match?.blackBoardPointsX2).toBe(1)
    expect(match?.games[1]).toMatchObject({
      boardNumber: 2,
      result: '1/2-1/2'
    })
    const two = {
      ...source,
      rounds: [
        {
          ...source.rounds[0],
          matches: [
            ...source.rounds[0].matches,
            {
              ...source.rounds[0].matches[0],
              tableNumber: 2
            }
          ]
        }
      ]
    }
    const paginated = buildPairingsDocument(two, 1)
    expect(paginated.pages).toHaveLength(2)
    expect(paginated.pages[0]?.matches[0]?.games).toHaveLength(20)
    expect(paginated.pages[1]?.matches[0]?.tableNumber).toBe(2)
  })

  it('builds blank cut-out score sheets without prefilled results', () => {
    const source = individualSource()
    const document = buildScoreSheetsDocument(source, 1)
    expect(document.pages[0]?.cards).toHaveLength(2)
    const serialized = JSON.stringify(document)
    expect(serialized).not.toContain('"result"')
    expect(serialized).not.toContain('1-0')
    expect(document.pages[0]?.cards[0]?.boards).toEqual([])

    const team = buildScoreSheetsDocument(teamSource(20), 1)
    expect(scoreSheetCardsPerPage(true, 20)).toBe(1)
    expect(team.pages).toHaveLength(1)
    expect(team.pages[0]?.cards[0]?.boards).toHaveLength(20)
    expect(scoreSheetCardsPerPage(true, 4)).toBeGreaterThan(1)
    expect(scoreSheetCardsPerPage(false, 0)).toBe(8)
  })

  it('excludes byes from score sheets and returns an empty page when needed', () => {
    const many = manyPlayersSource(5)
    const document = buildScoreSheetsDocument(many, 1)
    expect(document.pages.flatMap((page) => page.cards)).toHaveLength(2)
    expect(JSON.stringify(document)).not.toContain('PAIRING_BYE')

    const noMatches = {
      ...many,
      rounds: [
        {
          roundNumber: 1,
          status: 'PUBLISHED' as const,
          matches: [
            individualMatch(1, 'p1', null, 'BYE', { byeType: 'PAIRING_BYE' })
          ]
        }
      ]
    }
    const empty = buildScoreSheetsDocument(noMatches, 1)
    expect(empty.pages).toHaveLength(1)
    expect(empty.pages[0]?.cards).toHaveLength(0)
  })

  it('reports a structured error for an unknown round', () => {
    const source = individualSource()
    expect(() => buildPairingsDocument(source, 9)).toThrow(PrintBuildError)
    try {
      buildPairingsDocument(source, 9)
    } catch (error) {
      expect((error as PrintBuildError).code).toBe('ROUND_NOT_FOUND')
    }
    expect(() => buildPairingsDocument({ ...source, rounds: [] }, null)).toThrow(
      PrintBuildError
    )
  })
})

describe('standings document', () => {
  it('shows configured tie-breaks and preserves absolute positions under filters', () => {
    const source = individualSource()
    const full = buildStandingsDocument(source)
    expect(full.meta.throughRound).toBe(2)
    expect(full.meta.tieBreaks).toEqual(['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'])
    const allRows = full.pages.flatMap((page) => page.rows)
    expect(allRows).toHaveLength(4)
    expect(allRows[0]?.name).toBe('Della Valle-Lunghissima Alessandra Maria')
    expect(allRows[0]?.scoreX2).toBe(3)
    expect(allRows.every((row) => row.filterPosition === null)).toBe(true)
    expect(allRows[0]?.tieBreaks.map((entry) => entry.code)).toEqual([
      'BH-C1',
      'BH',
      'SB',
      'DE',
      'WIN',
      'BWG'
    ])

    const female = buildStandingsDocument(source, { kind: 'FEMALE' })
    expect(female.totalParticipants).toBe(4)
    expect(female.filterLabel).toBe('Femminile')
    const femaleRows = female.pages.flatMap((page) => page.rows)
    expect(femaleRows.map((row) => row.name)).toEqual([
      'Della Valle-Lunghissima Alessandra Maria',
      'Verdi Carla'
    ])
    expect(femaleRows.map((row) => row.filterPosition)).toEqual([1, 2])
    for (const row of femaleRows) {
      const fullRow = allRows.find((entry) => entry.entityId === row.entityId)
      expect(row.absoluteRank).toBe(fullRow?.absoluteRank)
      expect(row.absolutePosition).toBe(fullRow?.absolutePosition)
      expect(row.scoreX2).toBe(fullRow?.scoreX2)
    }
  })

  it('keeps ex aequo ties and paginates long standings', () => {
    const tied = buildStandingsDocument(allDrawsSource(4))
    const rows = tied.pages.flatMap((page) => page.rows)
    expect(rows.every((row) => row.exAequo)).toBe(true)
    expect(rows.every((row) => row.absoluteRank === 1)).toBe(true)

    const many = buildStandingsDocument(manyPlayersSource(36))
    expect(many.totalParticipants).toBe(36)
    expect(many.pages.map((page) => page.rows.length)).toEqual([
      STANDINGS_ROWS_PER_PAGE,
      STANDINGS_ROWS_PER_PAGE,
      4
    ])
  })

  it('handles team standings with match points as primary score and team Elo filter', () => {
    const source = teamSource(4)
    const full = buildStandingsDocument(source)
    const rows = full.pages.flatMap((page) => page.rows)
    expect(rows).toHaveLength(2)
    expect(rows.every((row) => row.matchPointsX2 === 4)).toBe(true)
    expect(rows.map((row) => row.name)).toContain('Scacchistica Aurora Grandissima')
    const elo = buildStandingsDocument(source, {
      kind: 'ELO_BAND',
      eloMin: 2000,
      eloMax: 3000
    })
    expect(elo.pages.flatMap((page) => page.rows)).toHaveLength(1)
    expect(elo.pages.flatMap((page) => page.rows)[0]?.name).toBe(
      'Scacchistica Aurora Grandissima'
    )
  })
})

describe('crosstable document', () => {
  it('renders individual results with colour and round, including double rounds', () => {
    const base = individualSource()
    const source: PrintSource = {
      ...base,
      rounds: [
        ...base.rounds.slice(0, 2),
        {
          roundNumber: 4,
          status: 'PUBLISHED',
          matches: [individualMatch(1, 'p2', 'p1', '1-0')]
        }
      ]
    }
    const document = buildCrosstableDocument(source)
    expect(document.landscape).toBe(true)
    expect(document.participants).toHaveLength(4)
    const p1Row = document.pages[0]?.rows.find(
      (row) => row.participant.entityId === 'p1'
    )
    const p2ColumnIndex = (document.pages[0]?.columns ?? []).findIndex(
      (column) => column.entityId === 'p2'
    )
    const cell = p1Row?.cells[p2ColumnIndex]
    expect(cell?.encounters).toHaveLength(2)
    expect(cell?.encounters[0]).toMatchObject({
      roundNumber: 1,
      color: 'W',
      resultLabel: '1',
      pending: false
    })
    expect(cell?.encounters[1]).toMatchObject({
      roundNumber: 4,
      color: 'B',
      resultLabel: '0',
      pending: false
    })
  })

  it('renders team match points and board points for a double round', () => {
    const source = teamSource(20)
    const document = buildCrosstableDocument(source)
    expect(document.landscape).toBe(true)
    const rowA = document.pages[0]?.rows.find(
      (row) => row.participant.entityId === 'ta'
    )
    const colB = (document.pages[0]?.columns ?? []).findIndex(
      (column) => column.entityId === 'tb'
    )
    const cell = rowA?.cells[colB]
    expect(cell?.encounters).toHaveLength(2)
    expect(cell?.encounters[0]).toMatchObject({
      roundNumber: 1,
      color: 'HOME',
      resultLabel: '2',
      detail: '19½–½'
    })
    expect(cell?.encounters[1]).toMatchObject({
      roundNumber: 2,
      color: 'AWAY',
      resultLabel: '0',
      detail: '0–20'
    })
  })

  it('paginates wide crosstables in columns and rows', () => {
    const source = manyPlayersSource(25)
    const document = buildCrosstableDocument(source)
    expect(document.participants).toHaveLength(25)
    const columnPages = Math.ceil(25 / CROSSTABLE_COLUMNS_PER_PAGE)
    const rowPages = Math.ceil(25 / CROSSTABLE_ROWS_PER_PAGE)
    expect(document.pages).toHaveLength(columnPages * rowPages)
    expect(document.pages[0]?.columns).toHaveLength(18)
    expect(document.pages[0]?.rows).toHaveLength(14)
    const lastPage = document.pages[document.pages.length - 1]
    expect(lastPage?.pageNumber).toBe(columnPages * rowPages)
    expect(lastPage?.totalPages).toBe(columnPages * rowPages)

    for (const page of document.pages) {
      for (const row of page.rows) {
        const diagonalIndex = page.columns.findIndex(
          (column) => column.entityId === row.participant.entityId
        )

        if (diagonalIndex >= 0) {
          expect(row.cells[diagonalIndex]).toBeNull()
        }
      }
    }
  })
})

describe('print dispatcher and naming', () => {
  it('dispatches every document kind and produces safe PDF file names', () => {
    const source = individualSource()
    const filter: PrintFilter = { kind: 'FEMALE' }
    const roster = buildPrintDocument(source, { kind: 'ROSTER', filter })
    expect(roster.kind).toBe('ROSTER')
    expect(suggestedPdfFileName(roster)).toBe(
      'Torneo-di-Prova-Citta-di-Lungonome-iscritti.pdf'
    )
    const pairings = buildPrintDocument(source, { kind: 'PAIRINGS', roundNumber: 1 })
    expect(pairings.kind).toBe('PAIRINGS')
    expect(suggestedPdfFileName(pairings)).toMatch(/abbinamenti-turno-1\.pdf$/)
    const sheets = buildPrintDocument(source, { kind: 'SCORESHEETS', roundNumber: 2 })
    expect(sheets.kind).toBe('SCORESHEETS')
    expect(suggestedPdfFileName(sheets)).toMatch(/segnapunti-turno-2\.pdf$/)
    const standings = buildPrintDocument(source, { kind: 'STANDINGS', filter })
    expect(standings.kind).toBe('STANDINGS')
    expect(suggestedPdfFileName(standings)).toBe(
      'Torneo-di-Prova-Citta-di-Lungonome-classifica-femminile.pdf'
    )
    const cross = buildPrintDocument(source, { kind: 'CROSSTABLE' })
    expect(cross.kind).toBe('CROSSTABLE')
    expect(suggestedPdfFileName(cross)).toMatch(/tabellone-incrociato\.pdf$/)
  })
})

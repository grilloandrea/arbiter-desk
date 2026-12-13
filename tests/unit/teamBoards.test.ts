import { describe, expect, it } from 'vitest'
import {
  buildTeamGames,
  computeTeamAverageElo,
  invertGameResult,
  invertTeamGames,
  selectTeamFormation,
  whiteTeamForBoard
} from '../../src/core/pairing/teamBoards'
import type { RosterPlayer } from '../../src/core/types'

function rosterPlayer(
  id: string,
  rosterOrder: number,
  overrides: Partial<RosterPlayer> = {}
): RosterPlayer {
  return {
    id,
    rosterOrder,
    elo: 2000 - rosterOrder * 50,
    isActive: true,
    ...overrides
  }
}

describe('team average Elo', () => {
  it('uses the first boards_per_team active players and excludes reserves', () => {
    const roster = [
      rosterPlayer('p1', 1, { elo: 2200 }),
      rosterPlayer('p2', 2, { elo: 2100 }),
      rosterPlayer('p3', 3, { elo: 2000 }),
      rosterPlayer('p4', 4, { elo: 1900 }),
      rosterPlayer('p5', 5, { elo: 2500 })
    ]

    expect(computeTeamAverageElo(roster, 4)).toEqual({
      sum: 8200,
      count: 4,
      average: 2050
    })
  })

  it('fills the board count with available players when the roster is short', () => {
    const average = computeTeamAverageElo(
      [
        rosterPlayer('p1', 1, { elo: 2000 }),
        rosterPlayer('p2', 2, { elo: 1800 }),
        rosterPlayer('p3', 3, { elo: 2200, isActive: false })
      ],
      4
    )

    expect(average).toEqual({ sum: 3800, count: 2, average: 1900 })
  })
})

describe('team formations', () => {
  const roster = [
    rosterPlayer('p1', 1),
    rosterPlayer('p2', 2),
    rosterPlayer('p3', 3),
    rosterPlayer('p4', 4),
    rosterPlayer('p5', 5)
  ]

  it('takes the first available players by roster order by default', () => {
    expect(
      selectTeamFormation({
        roster,
        boardsPerTeam: 4,
        enforceBoardOrder: true
      })
    ).toEqual(['p1', 'p2', 'p3', 'p4'])
  })

  it('preserves relative roster order when a reserve replaces a starter', () => {
    expect(
      selectTeamFormation({
        roster,
        boardsPerTeam: 4,
        enforceBoardOrder: true,
        selectedPlayerIds: ['p1', 'p3', 'p4', 'p5']
      })
    ).toEqual(['p1', 'p3', 'p4', 'p5'])
  })

  it('allows free order when board order is disabled', () => {
    expect(
      selectTeamFormation({
        roster,
        boardsPerTeam: 2,
        enforceBoardOrder: false,
        selectedPlayerIds: ['p5', 'p1']
      })
    ).toEqual(['p5', 'p1'])
  })

  it('pads vacancies to boards_per_team', () => {
    expect(
      selectTeamFormation({
        roster,
        boardsPerTeam: 7,
        enforceBoardOrder: true
      })
    ).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', null, null])
  })

  it('rejects too many, duplicate, unknown or inactive players', () => {
    expect(() =>
      selectTeamFormation({
        roster,
        boardsPerTeam: 2,
        enforceBoardOrder: true,
        selectedPlayerIds: ['p1', 'p2', 'p3']
      })
    ).toThrow(/exceed/i)

    expect(() =>
      selectTeamFormation({
        roster,
        boardsPerTeam: 2,
        enforceBoardOrder: true,
        selectedPlayerIds: ['p1', 'p1']
      })
    ).toThrow(/duplicates/i)

    expect(() =>
      selectTeamFormation({
        roster,
        boardsPerTeam: 2,
        enforceBoardOrder: true,
        selectedPlayerIds: ['unknown']
      })
    ).toThrow(/not in the roster/i)

    expect(() =>
      selectTeamFormation({
        roster: [rosterPlayer('inactive', 1, { isActive: false })],
        boardsPerTeam: 1,
        enforceBoardOrder: true,
        selectedPlayerIds: ['inactive']
      })
    ).toThrow(/not active/i)
  })
})

describe('team board games', () => {
  it('assigns White to home on odd boards and away on even boards', () => {
    expect(whiteTeamForBoard('home', 'away', 1)).toBe('home')
    expect(whiteTeamForBoard('home', 'away', 2)).toBe('away')
    expect(whiteTeamForBoard('home', 'away', 7)).toBe('home')
  })

  it('builds boards for B = 1, 2, 4, 7 and 20', () => {
    for (const boards of [1, 2, 4, 7, 20]) {
      const home = Array.from({ length: boards }, (_value, index) => `h${index + 1}`)
      const away = Array.from({ length: boards }, (_value, index) => `a${index + 1}`)
      const games = buildTeamGames({
        boardsPerTeam: boards,
        homeLineup: home,
        awayLineup: away
      })

      expect(games).toHaveLength(boards)
      expect(games[0]).toMatchObject({ boardNumber: 1, whitePlayerId: 'h1', blackPlayerId: 'a1' })

      if (boards >= 2) {
        expect(games[1]).toMatchObject({ boardNumber: 2, whitePlayerId: 'a2', blackPlayerId: 'h2' })
      }

      expect(games.every((game) => game.result === 'PENDING')).toBe(true)
    }
  })

  it('turns missing players into board forfeits', () => {
    const games = buildTeamGames({
      boardsPerTeam: 4,
      homeLineup: [null, 'h2', 'h3', null],
      awayLineup: ['a1', null, 'a3', null]
    })

    expect(games[0]).toMatchObject({
      whitePlayerId: null,
      blackPlayerId: 'a1',
      result: '0F-1F'
    })
    expect(games[1]).toMatchObject({
      whitePlayerId: null,
      blackPlayerId: 'h2',
      result: '0F-1F'
    })
    expect(games[2]).toMatchObject({
      whitePlayerId: 'h3',
      blackPlayerId: 'a3',
      result: 'PENDING'
    })
    expect(games[3]).toMatchObject({
      whitePlayerId: null,
      blackPlayerId: null,
      result: '0F-0F'
    })
  })

  it('inverts colours on every board and mirrors results', () => {
    const games = buildTeamGames({
      boardsPerTeam: 2,
      homeLineup: ['h1', 'h2'],
      awayLineup: ['a1', 'a2']
    })
    const withResult = [
      { ...games[0], result: '1-0' as const },
      { ...games[1], result: '1F-0F' as const }
    ]

    const inverted = invertTeamGames(withResult)

    expect(inverted[0]).toMatchObject({
      whitePlayerId: 'a1',
      blackPlayerId: 'h1',
      result: '0-1'
    })
    expect(inverted[1]).toMatchObject({
      whitePlayerId: 'h2',
      blackPlayerId: 'a2',
      result: '0F-1F'
    })
    expect(invertGameResult('1/2-1/2')).toBe('1/2-1/2')
    expect(invertGameResult('0F-0F')).toBe('0F-0F')
  })
})

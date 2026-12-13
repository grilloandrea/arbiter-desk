import { describe, expect, it } from 'vitest'
import {
  GAME_SCALES,
  MATCH_SCALES,
  boardGamePoints,
  individualUnplayedPointsX2,
  matchPointsFromGamePoints,
  teamUnplayedAwardX2
} from '../../src/core/standings/scoring'
import { pointsToX2, x2ToPoints } from '../../src/shared/points'
import {
  boardGame,
  byeMatch,
  individualInput,
  individualMatch,
  participant,
  round,
  standingsResult,
  teamInput,
  teamMatch,
  rowOf,
  tieBreakOf
} from '../helpers/standings'

describe('score scales', () => {
  it('converts every scale to integer half-points', () => {
    expect(GAME_SCALES['1-0.5-0']).toEqual({ winX2: 2, drawX2: 1 })
    expect(GAME_SCALES['3-1-0']).toEqual({ winX2: 6, drawX2: 2 })
    expect(MATCH_SCALES['2-1-0']).toEqual({ winX2: 4, drawX2: 2 })
    expect(MATCH_SCALES['3-1-0']).toEqual({ winX2: 6, drawX2: 2 })
  })

  it('awards board points for every result in both game scales', () => {
    expect(boardGamePoints('1-0', GAME_SCALES['1-0.5-0'])).toMatchObject({
      whiteX2: 2,
      blackX2: 0,
      overTheBoard: true,
      forfeit: false,
      pending: false
    })
    expect(boardGamePoints('0-1', GAME_SCALES['3-1-0'])).toMatchObject({
      whiteX2: 0,
      blackX2: 6
    })
    expect(boardGamePoints('1/2-1/2', GAME_SCALES['3-1-0'])).toMatchObject({
      whiteX2: 2,
      blackX2: 2
    })
    expect(boardGamePoints('1F-0F', GAME_SCALES['1-0.5-0'])).toMatchObject({
      whiteX2: 2,
      blackX2: 0,
      overTheBoard: false,
      forfeit: true
    })
    expect(boardGamePoints('0F-1F', GAME_SCALES['3-1-0'])).toMatchObject({
      whiteX2: 0,
      blackX2: 6,
      overTheBoard: false,
      forfeit: true
    })
    expect(boardGamePoints('0F-0F', GAME_SCALES['1-0.5-0'])).toMatchObject({
      whiteX2: 0,
      blackX2: 0,
      forfeit: true,
      decided: false
    })
    expect(boardGamePoints('PENDING', GAME_SCALES['1-0.5-0'])).toMatchObject({
      pending: true,
      decided: false
    })
  })

  it('derives match points from the game-point totals', () => {
    const scale = MATCH_SCALES['2-1-0']

    expect(matchPointsFromGamePoints(5, 3, scale, true)).toEqual({
      whiteX2: 4,
      blackX2: 0,
      decided: true
    })
    expect(matchPointsFromGamePoints(3, 3, scale, true)).toEqual({
      whiteX2: 2,
      blackX2: 2,
      decided: true
    })
    expect(matchPointsFromGamePoints(0, 4, scale, true)).toEqual({
      whiteX2: 0,
      blackX2: 4,
      decided: true
    })
    expect(matchPointsFromGamePoints(0, 0, scale, false)).toEqual({
      whiteX2: 0,
      blackX2: 0,
      decided: false
    })
  })

  it('keeps pairing byes fixed and converts requested byes and forfeits', () => {
    expect(individualUnplayedPointsX2('PAIRING_BYE', 0, GAME_SCALES['1-0.5-0'])).toBe(2)
    expect(individualUnplayedPointsX2('PAIRING_BYE', 0, GAME_SCALES['3-1-0'])).toBe(2)
    expect(individualUnplayedPointsX2('REQUESTED_BYE', 0.5, GAME_SCALES['1-0.5-0'])).toBe(1)
    expect(individualUnplayedPointsX2('REQUESTED_BYE', 0, GAME_SCALES['1-0.5-0'])).toBe(0)
    expect(individualUnplayedPointsX2('SCHEDULED_BYE', 0.5, GAME_SCALES['1-0.5-0'])).toBe(0)
    expect(individualUnplayedPointsX2('FORFEIT', 0, GAME_SCALES['3-1-0'])).toBe(6)

    expect(
      teamUnplayedAwardX2(
        'PAIRING_BYE',
        0,
        3,
        GAME_SCALES['1-0.5-0'],
        MATCH_SCALES['2-1-0']
      )
    ).toEqual({ matchPointsX2: 4, boardPointsX2: 3 })
    expect(
      teamUnplayedAwardX2(
        'PAIRING_BYE',
        0,
        5,
        GAME_SCALES['3-1-0'],
        MATCH_SCALES['3-1-0']
      )
    ).toEqual({ matchPointsX2: 4, boardPointsX2: 5 })
    expect(
      teamUnplayedAwardX2(
        'REQUESTED_BYE',
        0.5,
        4,
        GAME_SCALES['1-0.5-0'],
        MATCH_SCALES['2-1-0']
      )
    ).toEqual({ matchPointsX2: 1, boardPointsX2: 0 })
    expect(
      teamUnplayedAwardX2(
        'SCHEDULED_BYE',
        0.5,
        4,
        GAME_SCALES['1-0.5-0'],
        MATCH_SCALES['2-1-0']
      )
    ).toEqual({ matchPointsX2: 0, boardPointsX2: 0 })
    expect(
      teamUnplayedAwardX2(
        'FORFEIT',
        0,
        4,
        GAME_SCALES['3-1-0'],
        MATCH_SCALES['2-1-0']
      )
    ).toEqual({ matchPointsX2: 4, boardPointsX2: 24 })
  })

  it('round-trips half-points through the shared helpers', () => {
    for (let value = 0; value <= 20; value += 1) {
      expect(pointsToX2(x2ToPoints(value))).toBe(value)
      expect(x2ToPoints(pointsToX2(value / 2))).toBe(value / 2)
    }
  })
})

describe('individual scoring', () => {
  it('uses game points as the primary score and counts only over-the-board wins', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [
            individualMatch(1, 'a', 'b', '1-0')
          ])
        ],
        { tieBreaks: ['BH', 'SB', 'WIN', 'BWG'] }
      )
    )

    const a = rowOf(result, 'a')
    const b = rowOf(result, 'b')

    expect(a.scoreX2).toBe(2)
    expect(a.gamePointsX2).toBe(2)
    expect(a.matchPointsX2).toBeNull()
    expect(a.overTheBoardWins).toBe(1)
    expect(a.tieBreaks.find((value) => value.code === 'WIN')?.value).toBe(1)
    expect(b.scoreX2).toBe(0)
    expect(b.tieBreaks.find((value) => value.code === 'WIN')?.value).toBe(0)
  })

  it('applies the 3-1-0 game scale without changing the pairing bye value', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3)],
        [
          round(1, [
            individualMatch(1, 'a', 'b', '1-0'),
            byeMatch(2, 'c', 'PAIRING_BYE')
          ])
        ],
        { scoringGame: '3-1-0' }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(6)
    expect(rowOf(result, 'b').scoreX2).toBe(0)
    expect(rowOf(result, 'c').scoreX2).toBe(2)
  })

  it('awards requested byes from the configured mode', () => {
    const half = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [byeMatch(1, 'a', 'REQUESTED_BYE'), byeMatch(2, 'b', 'SCHEDULED_BYE')])],
        { byePointsMode: 0.5 }
      )
    )
    const zero = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [byeMatch(1, 'a', 'REQUESTED_BYE'), byeMatch(2, 'b', 'SCHEDULED_BYE')])],
        { byePointsMode: 0 }
      )
    )

    expect(rowOf(half, 'a').scoreX2).toBe(1)
    expect(rowOf(half, 'b').scoreX2).toBe(0)
    expect(rowOf(zero, 'a').scoreX2).toBe(0)
  })
})

describe('team scoring', () => {
  it('derives GP from boards and MP from the GP comparison', () => {
    const result = standingsResult(
      teamInput(
        [participant('home', 1), participant('away', 2)],
        [
          round(1, [
            teamMatch(1, 'home', 'away', [
              boardGame(1, 'h1', 'a1', '1-0'),
              boardGame(2, 'a2', 'h2', '0-1'),
              boardGame(3, 'h3', 'a3', '1/2-1/2')
            ])
          ])
        ],
        { boardsPerTeam: 3, tieBreaks: ['GP', 'WIN', 'BWG'] }
      )
    )

    const home = rowOf(result, 'home')
    const away = rowOf(result, 'away')

    expect(home.scoreX2).toBe(4)
    expect(home.matchPointsX2).toBe(4)
    expect(home.gamePointsX2).toBe(5)
    expect(away.scoreX2).toBe(0)
    expect(away.gamePointsX2).toBe(1)
    expect(tieBreakOf(result, 'home', 'GP')).toMatchObject({ value: 5, scale: 2 })
    expect(tieBreakOf(result, 'home', 'WIN')).toMatchObject({ value: 1, scale: 1 })
    expect(tieBreakOf(result, 'home', 'BWG')).toMatchObject({ value: 1, scale: 1 })
  })

  it('awards 2 match points and B/2 game points for an odd-board pairing bye', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1)],
        [round(1, [byeMatch(1, 'a', 'PAIRING_BYE')])],
        { boardsPerTeam: 5, tieBreaks: ['GP', 'BH', 'SB'] }
      )
    )

    const a = rowOf(result, 'a')

    expect(a.scoreX2).toBe(4)
    expect(a.matchPointsX2).toBe(4)
    expect(a.gamePointsX2).toBe(5)
    expect(tieBreakOf(result, 'a', 'GP').value).toBe(5)
    expect(tieBreakOf(result, 'a', 'BH')).toMatchObject({ value: 4, scale: 2 })
    expect(tieBreakOf(result, 'a', 'SB')).toMatchObject({ value: 20, scale: 4 })
  })

  it('does not award match points while a team match has pending boards', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [
            teamMatch(1, 'a', 'b', [
              boardGame(1, 'a1', 'b1', '1-0'),
              boardGame(2, 'b2', 'a2', 'PENDING')
            ])
          ])
        ],
        { boardsPerTeam: 2 }
      )
    )

    expect(rowOf(result, 'a').gamePointsX2).toBe(2)
    expect(rowOf(result, 'a').scoreX2).toBe(0)
    expect(rowOf(result, 'b').scoreX2).toBe(0)
    expect(result.warnings.some((warning) => warning.code === 'PENDING_RESULTS')).toBe(true)
  })

  it('applies the 3-1-0 game and match scales', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2), participant('c', 3)],
        [
          round(1, [
            teamMatch(1, 'a', 'b', [
              boardGame(1, 'a1', 'b1', '1-0'),
              boardGame(2, 'b2', 'a2', '0-1'),
              boardGame(3, 'a3', 'b3', '1/2-1/2')
            ]),
            byeMatch(2, 'c', 'PAIRING_BYE')
          ])
        ],
        {
          boardsPerTeam: 3,
          scoringGame: '3-1-0',
          scoringMatch: '3-1-0',
          tieBreaks: ['GP']
        }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(6)
    expect(rowOf(result, 'a').gamePointsX2).toBe(14)
    expect(rowOf(result, 'b').scoreX2).toBe(0)
    expect(rowOf(result, 'b').gamePointsX2).toBe(2)
    expect(rowOf(result, 'c').scoreX2).toBe(4)
    expect(rowOf(result, 'c').gamePointsX2).toBe(3)
  })
})

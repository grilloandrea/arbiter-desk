import { describe, expect, it } from 'vitest'
import {
  boardGame,
  byeMatch,
  individualInput,
  individualMatch,
  participant,
  round,
  rowOf,
  standingsResult,
  teamInput,
  teamMatch,
  tieBreakOf
} from '../helpers/standings'
import type { StandingsInput } from '../../src/core/standings/types'

function fixtureA(overrides: Partial<StandingsInput['config']> = {}): StandingsInput {
  return individualInput(
    [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
    [
      round(1, [
        individualMatch(1, 'a', 'b', '1-0'),
        individualMatch(2, 'c', 'd', '1/2-1/2')
      ]),
      round(2, [
        individualMatch(1, 'c', 'a', '1/2-1/2'),
        individualMatch(2, 'd', 'b', '0-1')
      ]),
      round(3, [
        individualMatch(1, 'a', 'd', '1-0'),
        individualMatch(2, 'c', 'b', '0-1')
      ])
    ],
    { tieBreaks: ['BH-C1', 'BH', 'SB', 'WIN', 'BWG'], ...overrides }
  )
}

function fixtureByes(overrides: Partial<StandingsInput['config']> = {}): StandingsInput {
  return individualInput(
    [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
    [
      round(1, [
        byeMatch(1, 'a', 'PAIRING_BYE'),
        individualMatch(2, 'b', 'c', '0-1'),
        byeMatch(3, 'd', 'REQUESTED_BYE')
      ]),
      round(2, [
        individualMatch(1, 'a', 'b', '1/2-1/2'),
        individualMatch(2, 'c', 'd', '1-0')
      ]),
      round(3, [
        individualMatch(1, 'a', 'c', '1-0'),
        individualMatch(2, 'b', 'd', '1-0')
      ])
    ],
    { tieBreaks: ['BH-C1', 'BH', 'SB', 'WIN', 'BWG'], ...overrides }
  )
}

describe('Buchholz', () => {
  it('computes BH and BH-C1 from final opponent scores', () => {
    const result = standingsResult(fixtureA())

    expect(rowOf(result, 'a').scoreX2).toBe(5)
    expect(rowOf(result, 'b').scoreX2).toBe(4)
    expect(rowOf(result, 'c').scoreX2).toBe(2)
    expect(rowOf(result, 'd').scoreX2).toBe(1)

    expect(tieBreakOf(result, 'a', 'BH').value).toBe(7)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(8)
    expect(tieBreakOf(result, 'c', 'BH').value).toBe(10)
    expect(tieBreakOf(result, 'd', 'BH').value).toBe(11)

    expect(tieBreakOf(result, 'a', 'BH-C1').value).toBe(6)
    expect(tieBreakOf(result, 'b', 'BH-C1').value).toBe(7)
    expect(tieBreakOf(result, 'c', 'BH-C1').value).toBe(9)
    expect(tieBreakOf(result, 'd', 'BH-C1').value).toBe(9)
  })

  it('drops exactly one lowest contribution and yields zero with one contribution', () => {
    const result = standingsResult(fixtureA())
    const b = tieBreakOf(result, 'b', 'BH-C1')

    expect(b.contributions).toHaveLength(3)
    expect(b.contributions.filter((item) => !item.counted)).toHaveLength(1)
    expect(b.contributions.find((item) => !item.counted)?.weightedValue).toBe(1)

    const single = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [individualMatch(1, 'a', 'b', '1/2-1/2')])],
        { tieBreaks: ['BH', 'BH-C1'] }
      )
    )

    expect(tieBreakOf(single, 'a', 'BH').value).toBe(1)
    expect(tieBreakOf(single, 'a', 'BH-C1').value).toBe(0)
  })

  it('counts repeated opponents in a double round robin once per encounter', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [individualMatch(1, 'a', 'b', '1/2-1/2')]),
          round(2, [individualMatch(1, 'b', 'a', '1/2-1/2')]),
          round(3, [individualMatch(1, 'a', 'b', '1/2-1/2')]),
          round(4, [individualMatch(1, 'b', 'a', '1/2-1/2')])
        ],
        { tieBreaks: ['BH', 'BH-C1', 'SB'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(4)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(16)
    expect(tieBreakOf(result, 'a', 'BH-C1').value).toBe(12)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(16)
    expect(tieBreakOf(result, 'a', 'BH').contributions).toHaveLength(4)
  })
})

describe('virtual opponents', () => {
  it('uses the participant own final score for pairing and requested byes', () => {
    const result = standingsResult(fixtureByes())

    expect(rowOf(result, 'a').scoreX2).toBe(5)
    expect(rowOf(result, 'b').scoreX2).toBe(3)
    expect(rowOf(result, 'c').scoreX2).toBe(4)
    expect(rowOf(result, 'd').scoreX2).toBe(0)

    expect(tieBreakOf(result, 'a', 'BH').value).toBe(12)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(9)
    expect(tieBreakOf(result, 'c', 'BH').value).toBe(8)
    expect(tieBreakOf(result, 'd', 'BH').value).toBe(7)

    expect(tieBreakOf(result, 'a', 'BH-C1').value).toBe(9)
    expect(tieBreakOf(result, 'b', 'BH-C1').value).toBe(9)
    expect(tieBreakOf(result, 'c', 'BH-C1').value).toBe(8)
    expect(tieBreakOf(result, 'd', 'BH-C1').value).toBe(7)

    expect(tieBreakOf(result, 'a', 'SB').value).toBe(21)
    expect(tieBreakOf(result, 'b', 'SB').value).toBe(5)
    expect(tieBreakOf(result, 'c', 'SB').value).toBe(6)
    expect(tieBreakOf(result, 'd', 'SB').value).toBe(0)

    const pairingBye = rowOf(result, 'a').encounters.find(
      (encounter) => encounter.byeType === 'PAIRING_BYE'
    )
    expect(pairingBye).toMatchObject({
      isVirtual: true,
      opponentId: null,
      ownGamePointsX2: 2
    })

    const requestedBye = rowOf(result, 'd').encounters.find(
      (encounter) => encounter.byeType === 'REQUESTED_BYE'
    )
    expect(requestedBye).toMatchObject({
      isVirtual: true,
      opponentId: null,
      ownGamePointsX2: 0
    })
  })

  it('uses the configured requested-bye half-point', () => {
    const result = standingsResult(fixtureByes({ byePointsMode: 0.5 }))

    expect(rowOf(result, 'd').scoreX2).toBe(1)
    expect(tieBreakOf(result, 'd', 'BH').value).toBe(8)
    expect(tieBreakOf(result, 'd', 'SB').value).toBe(1)
  })

  it('uses a virtual opponent for a scheduled bye worth zero', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3)],
        [
          round(1, [
            byeMatch(1, 'a', 'SCHEDULED_BYE'),
            individualMatch(2, 'b', 'c', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'b', '1-0'),
            byeMatch(2, 'c', 'SCHEDULED_BYE')
          ])
        ],
        { tieBreaks: ['BH', 'SB'] }
      )
    )

    const a = rowOf(result, 'a')
    const scheduled = a.encounters.find(
      (encounter) => encounter.byeType === 'SCHEDULED_BYE'
    )

    expect(scheduled).toMatchObject({
      isVirtual: true,
      opponentId: null,
      ownGamePointsX2: 0,
      origin: 'BYE'
    })
    expect(a.scoreX2).toBe(2)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(4)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(4)
  })

  it('awards a team requested bye from the configured mode', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2), participant('c', 3)],
        [
          round(1, [
            byeMatch(1, 'a', 'REQUESTED_BYE'),
            teamMatch(2, 'b', 'c', [
              boardGame(1, 'b1', 'c1', '1-0'),
              boardGame(2, 'c2', 'b2', '0-1')
            ])
          ])
        ],
        { boardsPerTeam: 2, byePointsMode: 0.5, tieBreaks: ['BH', 'SB'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(1)
    expect(rowOf(result, 'a').gamePointsX2).toBe(0)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(1)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(0)
  })
})

describe('Sonneborn-Berger', () => {
  it('gives a draw half the opponent contribution without floating point', () => {
    const result = standingsResult(fixtureA())

    expect(tieBreakOf(result, 'a', 'SB')).toMatchObject({ value: 12, scale: 4 })
    expect(tieBreakOf(result, 'b', 'SB')).toMatchObject({ value: 6, scale: 4 })
    expect(tieBreakOf(result, 'c', 'SB')).toMatchObject({ value: 6, scale: 4 })
    expect(tieBreakOf(result, 'd', 'SB')).toMatchObject({ value: 2, scale: 4 })

    const drawContribution = tieBreakOf(result, 'a', 'SB').contributions.find(
      (item) => item.roundNumber === 2
    )
    expect(drawContribution).toMatchObject({
      opponentScoreX2: 2,
      ownPointsX2: 1,
      weightedValue: 2,
      counted: true
    })
  })

  it('gives zero to a lost game and a full product to a won game', () => {
    const result = standingsResult(fixtureA())

    const loss = tieBreakOf(result, 'c', 'SB').contributions.find(
      (item) => item.roundNumber === 3
    )
    const win = tieBreakOf(result, 'b', 'SB').contributions.find(
      (item) => item.roundNumber === 2
    )

    expect(loss).toMatchObject({ ownPointsX2: 0, weightedValue: 0 })
    expect(win).toMatchObject({ opponentScoreX2: 1, ownPointsX2: 2, weightedValue: 2 })
  })

  it('uses opponent match points and own game points in team EMGSB', () => {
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
          ]),
          round(2, [
            teamMatch(1, 'c', 'a', [
              boardGame(1, 'c1', 'a1', '1-0'),
              boardGame(2, 'a2', 'c2', '0-1'),
              boardGame(3, 'c3', 'a3', '1-0')
            ]),
            byeMatch(2, 'b', 'PAIRING_BYE')
          ]),
          round(3, [
            teamMatch(1, 'b', 'c', [
              boardGame(1, 'b1', 'c1', '1/2-1/2'),
              boardGame(2, 'c2', 'b2', '1/2-1/2'),
              boardGame(3, 'b3', 'c3', '1/2-1/2')
            ]),
            byeMatch(2, 'a', 'PAIRING_BYE')
          ])
        ],
        { boardsPerTeam: 3, tieBreaks: ['SB', 'GP', 'WIN', 'BWG'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(8)
    expect(rowOf(result, 'b').scoreX2).toBe(6)
    expect(rowOf(result, 'c').scoreX2).toBe(10)

    expect(tieBreakOf(result, 'a', 'SB').value).toBe(54)
    expect(tieBreakOf(result, 'b', 'SB').value).toBe(56)
    expect(tieBreakOf(result, 'c', 'SB').value).toBe(96)

    expect(tieBreakOf(result, 'a', 'GP').value).toBe(8)
    expect(tieBreakOf(result, 'b', 'GP').value).toBe(7)
    expect(tieBreakOf(result, 'c', 'GP').value).toBe(12)

    expect(tieBreakOf(result, 'a', 'WIN').value).toBe(1)
    expect(tieBreakOf(result, 'b', 'WIN').value).toBe(0)
    expect(tieBreakOf(result, 'c', 'WIN').value).toBe(1)

    expect(tieBreakOf(result, 'a', 'BWG').value).toBe(1)
    expect(tieBreakOf(result, 'b', 'BWG').value).toBe(0)
    expect(tieBreakOf(result, 'c', 'BWG').value).toBe(1)
  })
})

describe('GP, WIN and BWG with unplayed games', () => {
  it('does not count an individual forfeit win as WIN or BWG but uses a virtual opponent', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [individualMatch(1, 'a', 'b', '1F-0F')])],
        { tieBreaks: ['BH', 'SB', 'WIN', 'BWG'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(2)
    expect(rowOf(result, 'a').forfeitCount).toBe(1)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(2)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(4)
    expect(tieBreakOf(result, 'a', 'WIN').value).toBe(0)
    expect(tieBreakOf(result, 'a', 'BWG').value).toBe(0)
    expect(rowOf(result, 'a').encounters[0]).toMatchObject({
      isVirtual: true,
      opponentId: null,
      origin: 'FORFEIT'
    })
  })

  it('does not count a team forfeit-only match as WIN or BWG', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [
            teamMatch(1, 'a', 'b', [
              boardGame(1, 'a1', 'b1', '1F-0F'),
              boardGame(2, 'b2', 'a2', '0F-0F')
            ])
          ])
        ],
        { boardsPerTeam: 2, tieBreaks: ['GP', 'WIN', 'BWG'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(4)
    expect(rowOf(result, 'a').gamePointsX2).toBe(2)
    expect(rowOf(result, 'a').forfeitCount).toBe(1)
    expect(tieBreakOf(result, 'a', 'WIN').value).toBe(0)
    expect(tieBreakOf(result, 'a', 'BWG').value).toBe(0)
    expect(result.warnings.some((warning) => warning.code === 'DOUBLE_FORFEIT')).toBe(true)
  })

  it('awards a full match forfeit at the configured scale', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1)],
        [round(1, [byeMatch(1, 'a', 'FORFEIT')])],
        {
          boardsPerTeam: 3,
          scoringGame: '3-1-0',
          scoringMatch: '2-1-0',
          tieBreaks: ['GP', 'BH', 'SB']
        }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(4)
    expect(rowOf(result, 'a').gamePointsX2).toBe(18)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(4)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(72)
  })
})

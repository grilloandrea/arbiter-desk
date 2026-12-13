import { describe, expect, it } from 'vitest'
import type { StandingsInput } from '../../src/core/standings/types'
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
    { tieBreaks: ['BH', 'SB'], ...overrides }
  )
}

describe('ordered tie-break application', () => {
  it('partitions by BH without replacing an earlier score group', () => {
    const result = standingsResult(
      individualInput(
        [
          participant('a', 1),
          participant('b', 2),
          participant('c', 3),
          participant('d', 4),
          participant('e', 5)
        ],
        [
          round(1, [
            individualMatch(1, 'a', 'c', '1/2-1/2'),
            individualMatch(2, 'b', 'd', '1-0')
          ]),
          round(2, [individualMatch(1, 'a', 'e', '1-0')]),
          round(3, [individualMatch(1, 'b', 'e', '1/2-1/2')])
        ],
        { tieBreaks: ['BH'] }
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['a', 'b', 'e', 'c', 'd'])
    expect(rowOf(result, 'a').rank).toBe(1)
    expect(rowOf(result, 'b').rank).toBe(2)
    expect(rowOf(result, 'e').rank).toBe(3)
    expect(rowOf(result, 'c').rank).toBe(4)
    expect(rowOf(result, 'd').rank).toBe(5)
  })

  it('partitions by SB after an equal BH', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'a', 'c', '1-0'),
            individualMatch(2, 'b', 'd', '1/2-1/2')
          ]),
          round(2, [
            individualMatch(1, 'd', 'a', '1-0'),
            individualMatch(2, 'c', 'b', '1/2-1/2')
          ])
        ],
        { tieBreaks: ['BH', 'SB'] }
      )
    )

    expect(tieBreakOf(result, 'a', 'BH').value).toBe(4)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(4)
    expect(tieBreakOf(result, 'a', 'SB').value).toBe(2)
    expect(tieBreakOf(result, 'b', 'SB').value).toBe(4)
    expect(result.rows.map((row) => row.entityId)).toEqual(['d', 'b', 'a', 'c'])
  })
})

describe('direct encounter', () => {
  it('applies the mini-table when every tied participant has met', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'b', 'a', '1-0'),
            individualMatch(2, 'd', 'c', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'c', '1-0'),
            individualMatch(2, 'b', 'd', '1-0')
          ]),
          round(3, [
            individualMatch(1, 'a', 'd', '1-0'),
            individualMatch(2, 'c', 'b', '1-0')
          ])
        ],
        { tieBreaks: ['DE'] }
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['b', 'a', 'd', 'c'])
    expect(tieBreakOf(result, 'a', 'DE')).toMatchObject({
      applicable: true,
      value: 0,
      scale: 2
    })
    expect(tieBreakOf(result, 'b', 'DE')).toMatchObject({ applicable: true, value: 2 })
    expect(tieBreakOf(result, 'c', 'DE')).toMatchObject({ applicable: true, value: 0 })
    expect(tieBreakOf(result, 'd', 'DE')).toMatchObject({ applicable: true, value: 2 })

    const step = result.trace.find((entry) => entry.code === 'DE')
    expect(step).toMatchObject({ applicable: true, appliedGroups: 2, skippedGroups: 0 })
  })

  it('skips DE when two tied participants have never met', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3)],
        [
          round(1, [
            individualMatch(1, 'a', 'c', '1-0'),
            byeMatch(2, 'b', 'PAIRING_BYE')
          ]),
          round(2, [
            individualMatch(1, 'c', 'b', '0-1'),
            byeMatch(2, 'a', 'PAIRING_BYE')
          ])
        ],
        { tieBreaks: ['DE', 'BWG'] }
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['b', 'a', 'c'])
    expect(tieBreakOf(result, 'a', 'DE')).toMatchObject({
      applicable: false,
      value: null
    })
    expect(tieBreakOf(result, 'b', 'DE')).toMatchObject({
      applicable: false,
      value: null
    })
    expect(tieBreakOf(result, 'a', 'BWG').value).toBe(0)
    expect(tieBreakOf(result, 'b', 'BWG').value).toBe(1)

    const step = result.trace.find((entry) => entry.code === 'DE')
    expect(step).toMatchObject({ applicable: false, appliedGroups: 0, skippedGroups: 1 })
  })

  it('keeps a subgroup tied when DE does not split it and continues with the next criterion', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'a', 'c', '1-0'),
            individualMatch(2, 'b', 'd', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'b', '1/2-1/2'),
            individualMatch(2, 'c', 'd', '1-0')
          ])
        ],
        { tieBreaks: ['DE', 'BH'] }
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['a', 'b', 'c', 'd'])
    expect(tieBreakOf(result, 'a', 'DE')).toMatchObject({ applicable: true, value: 1 })
    expect(tieBreakOf(result, 'b', 'DE')).toMatchObject({ applicable: true, value: 1 })
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(5)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(3)

    const deStep = result.trace.find((entry) => entry.code === 'DE')
    expect(deStep?.groups[0].memberIds).toEqual(['a', 'b'])
    const bhStep = result.trace.find((entry) => entry.code === 'BH')
    expect(bhStep?.groups.slice(0, 2).map((group) => group.memberIds)).toEqual([
      ['a'],
      ['b']
    ])
  })

  it('uses match points in a team direct encounter', () => {
    const win = (home: string, away: string) => [
      boardGame(1, `${home}1`, `${away}1`, '1-0'),
      boardGame(2, `${away}2`, `${home}2`, '0-1')
    ]

    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            teamMatch(1, 'b', 'a', win('b', 'a')),
            teamMatch(2, 'd', 'c', win('d', 'c'))
          ]),
          round(2, [
            teamMatch(1, 'a', 'c', win('a', 'c')),
            teamMatch(2, 'b', 'd', win('b', 'd'))
          ]),
          round(3, [
            teamMatch(1, 'a', 'd', win('a', 'd')),
            teamMatch(2, 'c', 'b', win('c', 'b'))
          ])
        ],
        { boardsPerTeam: 2, tieBreaks: ['DE'] }
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['b', 'a', 'd', 'c'])
    expect(tieBreakOf(result, 'a', 'DE').value).toBe(0)
    expect(tieBreakOf(result, 'b', 'DE').value).toBe(4)
    expect(tieBreakOf(result, 'c', 'DE').value).toBe(0)
    expect(tieBreakOf(result, 'd', 'DE').value).toBe(4)
  })
})

describe('ex aequo and TPN', () => {
  it('keeps a stable ex aequo without using TPN as a hidden criterion', () => {
    const input = individualInput(
      [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
      [
        round(1, [
          individualMatch(1, 'a', 'c', '1-0'),
          individualMatch(2, 'b', 'd', '1-0')
        ]),
        round(2, [
          individualMatch(1, 'a', 'd', '1-0'),
          individualMatch(2, 'b', 'c', '1-0')
        ])
      ],
      { tieBreaks: ['BH', 'BH-C1', 'SB', 'WIN', 'BWG'] }
    )

    const result = standingsResult(input)

    expect(result.rows.map((row) => row.entityId)).toEqual(['a', 'b', 'c', 'd'])
    expect(rowOf(result, 'a')).toMatchObject({ rank: 1, position: 1, exAequo: true })
    expect(rowOf(result, 'b')).toMatchObject({ rank: 1, position: 2, exAequo: true })
    expect(rowOf(result, 'c')).toMatchObject({ rank: 3, position: 3, exAequo: true })
    expect(rowOf(result, 'd')).toMatchObject({ rank: 3, position: 4, exAequo: true })

    const swapped = standingsResult({
      ...input,
      participants: [participant('a', 2), participant('b', 1), participant('c', 4), participant('d', 3)]
    })

    expect(swapped.rows.map((row) => row.entityId)).toEqual(['b', 'a', 'd', 'c'])
    expect(rowOf(swapped, 'a').rank).toBe(1)
    expect(rowOf(swapped, 'b').rank).toBe(1)
    expect(rowOf(swapped, 'c').rank).toBe(3)
    expect(rowOf(swapped, 'd').rank).toBe(3)
  })

  it('supports very large TPN values without changing ordering semantics', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1000), participant('b', 2000)],
        [round(1, [individualMatch(1, 'a', 'b', '1-0')])]
      )
    )

    expect(result.rows.map((row) => row.entityId)).toEqual(['a', 'b'])
  })
})

describe('live standings and retroactive recalculation', () => {
  it('limits the snapshot to the requested round', () => {
    const result = standingsResult(fixtureA(), 1)

    expect(result.throughRound).toBe(1)
    expect(result.lastIncludedRound).toBe(1)
    expect(rowOf(result, 'a').scoreX2).toBe(2)
    expect(rowOf(result, 'b').scoreX2).toBe(0)
    expect(rowOf(result, 'c').scoreX2).toBe(1)
    expect(rowOf(result, 'd').scoreX2).toBe(1)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(0)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(2)
    expect(tieBreakOf(result, 'c', 'BH').value).toBe(1)
    expect(tieBreakOf(result, 'd', 'BH').value).toBe(1)
    expect(tieBreakOf(result, 'c', 'SB').value).toBe(1)
    expect(tieBreakOf(result, 'd', 'SB').value).toBe(1)

    const empty = standingsResult(fixtureA(), 0)
    expect(empty.lastIncludedRound).toBeNull()
    expect(empty.rows.every((row) => row.scoreX2 === 0)).toBe(true)
    expect(empty.rows.every((row) => row.rank === 1 && row.exAequo)).toBe(true)
  })

  it('recomputes every downstream value after a retroactive result correction', () => {
    const original = standingsResult(fixtureA())
    const correctedInput = individualInput(
      [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
      [
        round(1, [
          individualMatch(1, 'a', 'b', '0-1'),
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
      { tieBreaks: ['BH', 'SB'] }
    )
    const corrected = standingsResult(correctedInput)

    expect(original.rows.map((row) => row.entityId)).toEqual(['a', 'b', 'c', 'd'])
    expect(corrected.rows.map((row) => row.entityId)).toEqual(['b', 'a', 'c', 'd'])

    expect(rowOf(original, 'a').scoreX2).toBe(5)
    expect(rowOf(corrected, 'a').scoreX2).toBe(3)
    expect(rowOf(original, 'b').scoreX2).toBe(4)
    expect(rowOf(corrected, 'b').scoreX2).toBe(6)

    expect(tieBreakOf(original, 'a', 'BH').value).toBe(7)
    expect(tieBreakOf(corrected, 'a', 'BH').value).toBe(9)
    expect(tieBreakOf(original, 'b', 'BH').value).toBe(8)
    expect(tieBreakOf(corrected, 'b', 'BH').value).toBe(6)

    expect(tieBreakOf(original, 'a', 'SB').value).toBe(12)
    expect(tieBreakOf(corrected, 'a', 'SB').value).toBe(4)
    expect(tieBreakOf(original, 'b', 'SB').value).toBe(6)
    expect(tieBreakOf(corrected, 'b', 'SB').value).toBe(12)
    expect(tieBreakOf(original, 'c', 'SB').value).toBe(6)
    expect(tieBreakOf(corrected, 'c', 'SB').value).toBe(4)
    expect(tieBreakOf(original, 'd', 'BH').value).toBe(11)
    expect(tieBreakOf(corrected, 'd', 'BH').value).toBe(11)
  })

  it('recomputes BH and SB when a historical round changes the opponent', () => {
    const first = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'a', 'b', '1-0'),
            individualMatch(2, 'c', 'd', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'd', '1-0'),
            individualMatch(2, 'c', 'b', '1-0')
          ])
        ],
        { tieBreaks: ['BH', 'SB'] }
      )
    )
    const second = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'a', 'b', '1-0'),
            individualMatch(2, 'c', 'd', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'c', '1-0'),
            individualMatch(2, 'b', 'd', '1-0')
          ])
        ],
        { tieBreaks: ['BH', 'SB'] }
      )
    )

    expect(tieBreakOf(first, 'a', 'BH').value).toBe(0)
    expect(tieBreakOf(second, 'a', 'BH').value).toBe(4)
    expect(tieBreakOf(first, 'a', 'SB').value).toBe(0)
    expect(tieBreakOf(second, 'a', 'SB').value).toBe(8)
  })
})

describe('warnings', () => {
  it('warns when Buchholz is selected for a round robin but still applies it', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [individualMatch(1, 'a', 'b', '1/2-1/2')])],
        { pairingSystem: 'ROUND_ROBIN', tieBreaks: ['BH'] }
      )
    )

    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'BUCHHOLZ_IN_ROUND_ROBIN', severity: 'WARNING' })
    )
    expect(tieBreakOf(result, 'a', 'BH').applicable).toBe(true)
  })

  it('skips GP in individual standings with an explicit warning', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [individualMatch(1, 'a', 'b', '1-0')])],
        { tieBreaks: ['GP'] }
      )
    )

    expect(result.warnings).toContainEqual(
      expect.objectContaining({ code: 'GP_IGNORED_IN_INDIVIDUAL', severity: 'INFO' })
    )
    expect(tieBreakOf(result, 'a', 'GP')).toMatchObject({
      applicable: false,
      value: null
    })
    expect(result.trace.find((step) => step.code === 'GP')?.applicable).toBe(false)
  })
})

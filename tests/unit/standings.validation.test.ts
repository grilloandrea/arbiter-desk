import { describe, expect, it } from 'vitest'
import { calculateStandings } from '../../src/core/standings/standings'
import type {
  StandingsInput,
  StandingsWarning
} from '../../src/core/standings/types'
import {
  boardGame,
  byeMatch,
  individualConfig,
  individualInput,
  individualMatch,
  participant,
  round,
  rowOf,
  standingsResult,
  teamInput,
  teamMatch,
  tieBreakOf,
  withTieBreaks
} from '../helpers/standings'

function errorOf(input: StandingsInput, throughRound?: number) {
  const outcome = calculateStandings(input, throughRound)

  if (outcome.ok) {
    throw new Error('expected the calculation to fail')
  }

  return outcome.error
}

describe('input validation', () => {
  const base = individualInput(
    [participant('a', 1), participant('b', 2)],
    [round(1, [individualMatch(1, 'a', 'b', '1-0')])]
  )

  it('rejects duplicate participant ids and TPNs', () => {
    expect(
      errorOf({
        ...base,
        participants: [participant('a', 1), participant('a', 2)]
      }).code
    ).toBe('INVALID_PARTICIPANT')

    expect(
      errorOf({
        ...base,
        participants: [participant('a', 1), participant('b', 1)]
      }).code
    ).toBe('INVALID_PARTICIPANT')
  })

  it('rejects unknown entities, duplicate rounds and duplicate participants in a round', () => {
    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2)],
          [round(1, [individualMatch(1, 'a', 'unknown', '1-0')])]
        )
      ).code
    ).toBe('UNKNOWN_ENTITY')

    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
          [
            round(1, [
              individualMatch(1, 'a', 'b', '1-0'),
              individualMatch(2, 'c', 'd', '1-0')
            ]),
            round(1, [individualMatch(1, 'a', 'c', '1-0')])
          ]
        )
      ).code
    ).toBe('INVALID_ROUND')

    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2), participant('c', 3)],
          [
            round(1, [
              individualMatch(1, 'a', 'b', '1-0'),
              individualMatch(2, 'a', 'c', '1-0')
            ])
          ]
        )
      ).code
    ).toBe('INVALID_ROUND')

    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
          [
            round(1, [
              individualMatch(1, 'a', 'b', '1-0'),
              individualMatch(1, 'c', 'd', '1-0')
            ])
          ]
        )
      ).code
    ).toBe('INVALID_MATCH')
  })

  it('rejects invalid result and bye combinations', () => {
    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2)],
          [round(1, [individualMatch(1, 'a', 'b', 'BYE')])]
        )
      ).code
    ).toBe('INVALID_RESULT')

    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2)],
          [round(1, [byeMatch(1, 'a', 'PAIRING_BYE', { result: '1-0' })])]
        )
      ).code
    ).toBe('INVALID_MATCH')

    expect(
      errorOf(
        teamInput(
          [participant('a', 1), participant('b', 2)],
          [
            round(1, [
              teamMatch(1, 'a', 'b', [], { result: '1-0' })
            ])
          ],
          { boardsPerTeam: 2 }
        )
      ).code
    ).toBe('INVALID_MATCH')

    expect(
      errorOf(
        individualInput(
          [participant('a', 1), participant('b', 2)],
          [
            round(1, [
              {
                ...individualMatch(1, 'a', 'b', '1-0'),
                games: [boardGame(1, 'x', 'y', '1-0')]
              }
            ])
          ]
        )
      ).code
    ).toBe('INVALID_MATCH')
  })

  it('rejects a played board without both players and board BYE results', () => {
    expect(
      errorOf(
        teamInput(
          [participant('a', 1), participant('b', 2)],
          [
            round(1, [
              teamMatch(1, 'a', 'b', [boardGame(1, null, 'b1', '1-0')])
            ])
          ],
          { boardsPerTeam: 1 }
        )
      ).code
    ).toBe('INVALID_RESULT')

    expect(
      errorOf(
        teamInput(
          [participant('a', 1), participant('b', 2)],
          [
            round(1, [
              teamMatch(1, 'a', 'b', [boardGame(1, 'a1', 'b1', 'BYE')])
            ])
          ],
          { boardsPerTeam: 1 }
        )
      ).code
    ).toBe('INVALID_RESULT')
  })

  it('rejects duplicate tie-breaks, team mode without boards and invalid throughRound', () => {
    expect(
      errorOf(
        individualInput(
          [participant('a', 1)],
          [],
          { tieBreaks: ['BH', 'BH'] }
        )
      ).code
    ).toBe('INVALID_CONFIG')

    expect(
      errorOf({
        ...base,
        config: { ...individualConfig(), mode: 'TEAM', boardsPerTeam: undefined }
      }).code
    ).toBe('INVALID_CONFIG')

    expect(errorOf(base, -1).code).toBe('INVALID_ROUND')
    expect(errorOf(base, 1.5).code).toBe('INVALID_ROUND')
  })

  it('ignores future rounds above throughRound', () => {
    const input = individualInput(
      [participant('a', 1), participant('b', 2)],
      [
        round(1, [individualMatch(1, 'a', 'b', '1-0')]),
        round(2, [individualMatch(1, 'a', 'unknown', '1-0')])
      ]
    )

    expect(calculateStandings(input, 1).ok).toBe(true)
    expect(errorOf(input, 2).code).toBe('UNKNOWN_ENTITY')
  })
})

describe('edge cases', () => {
  it('returns an empty standings table without rounds or participants', () => {
    const empty = standingsResult({
      participants: [],
      rounds: [],
      config: individualConfig({ tieBreaks: ['BH', 'BH-C1', 'SB', 'DE', 'WIN', 'BWG'] })
    })

    expect(empty.rows).toEqual([])
    expect(empty.lastIncludedRound).toBeNull()

    const zero = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [],
        { tieBreaks: ['BH', 'BH-C1', 'SB', 'DE', 'WIN', 'BWG'] }
      )
    )

    expect(zero.rows).toHaveLength(2)
    expect(zero.rows.every((row) => row.scoreX2 === 0)).toBe(true)
    expect(tieBreakOf(zero, 'a', 'BH').value).toBe(0)
    expect(tieBreakOf(zero, 'a', 'BH-C1').value).toBe(0)
    expect(tieBreakOf(zero, 'a', 'SB').value).toBe(0)
    expect(tieBreakOf(zero, 'a', 'DE')).toMatchObject({ applicable: false, value: null })
    expect(zero.rows.every((row) => row.rank === 1 && row.exAequo)).toBe(true)

    const teamZero = standingsResult(
      teamInput([participant('a', 1)], [], { boardsPerTeam: 4 })
    )

    expect(rowOf(teamZero, 'a')).toMatchObject({
      scoreX2: 0,
      matchPointsX2: 0,
      gamePointsX2: 0
    })
  })

  it('accepts a throughRound above the last stored round', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [round(1, [individualMatch(1, 'a', 'b', '1-0')])]
      ),
      99
    )

    expect(result.throughRound).toBe(99)
    expect(result.lastIncludedRound).toBe(1)
    expect(rowOf(result, 'a').scoreX2).toBe(2)
  })

  it('handles a two-sided forfeit won by the black entity', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [
            byeMatch(1, 'a', 'FORFEIT', {
              blackEntityId: 'b',
              forfeitWinnerEntityId: 'b'
            })
          ])
        ],
        { tieBreaks: ['BH', 'SB', 'WIN'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(0)
    expect(rowOf(result, 'b').scoreX2).toBe(2)
    expect(tieBreakOf(result, 'a', 'BH').value).toBe(0)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(2)
    expect(tieBreakOf(result, 'b', 'SB').value).toBe(4)
    expect(tieBreakOf(result, 'b', 'WIN').value).toBe(0)
  })

  it('handles a two-sided team forfeit won by the away team', () => {
    const result = standingsResult(
      teamInput(
        [participant('a', 1), participant('b', 2)],
        [
          round(1, [
            byeMatch(1, 'a', 'FORFEIT', {
              blackEntityId: 'b',
              forfeitWinnerEntityId: 'b'
            })
          ])
        ],
        { boardsPerTeam: 2, tieBreaks: ['GP', 'BH', 'SB', 'WIN'] }
      )
    )

    expect(rowOf(result, 'a').scoreX2).toBe(0)
    expect(rowOf(result, 'a').gamePointsX2).toBe(0)
    expect(rowOf(result, 'b').scoreX2).toBe(4)
    expect(rowOf(result, 'b').gamePointsX2).toBe(4)
    expect(tieBreakOf(result, 'b', 'GP').value).toBe(4)
    expect(tieBreakOf(result, 'b', 'BH').value).toBe(4)
    expect(tieBreakOf(result, 'b', 'SB').value).toBe(16)
    expect(tieBreakOf(result, 'b', 'WIN').value).toBe(0)
  })

  it('skips DE when a direct encounter is still pending', () => {
    const result = standingsResult(
      individualInput(
        [participant('a', 1), participant('b', 2), participant('c', 3), participant('d', 4)],
        [
          round(1, [
            individualMatch(1, 'a', 'c', '1-0'),
            individualMatch(2, 'b', 'd', '1-0')
          ]),
          round(2, [
            individualMatch(1, 'a', 'b', 'PENDING'),
            individualMatch(2, 'c', 'd', '1-0')
          ])
        ],
        { tieBreaks: ['DE'] }
      )
    )

    expect(rowOf(result, 'a').encounters[1].hasPendingBoards).toBe(true)
    expect(tieBreakOf(result, 'a', 'DE')).toMatchObject({
      applicable: false,
      value: null
    })
    expect(result.trace.find((step) => step.code === 'DE')?.applicable).toBe(false)
  })

  it('flags pending boards in a team encounter and skips DE', () => {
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
        { boardsPerTeam: 2, tieBreaks: ['DE'] }
      )
    )

    expect(rowOf(result, 'a').encounters[0].hasPendingBoards).toBe(true)
    expect(rowOf(result, 'a').scoreX2).toBe(0)
    expect(result.warnings.some((warning) => warning.code === 'PENDING_RESULTS')).toBe(true)
  })
})

describe('warning hygiene', () => {
  it('deduplicates and sorts warnings deterministically', () => {
    const input = individualInput(
      [participant('a', 1), participant('b', 2)],
      [round(1, [individualMatch(1, 'a', 'b', 'PENDING')])],
      { pairingSystem: 'ROUND_ROBIN', tieBreaks: ['BH', 'GP'] }
    )
    const first = standingsResult(input)
    const second = standingsResult(input)

    const keys = first.warnings.map(
      (warning) => `${warning.code}\u0000${warning.message}`
    )

    expect(new Set(keys).size).toBe(keys.length)
    expect(second.warnings).toEqual(first.warnings)

    const sorted: StandingsWarning[] = [...first.warnings].sort((left, right) =>
      left.code < right.code ? -1 : left.code > right.code ? 1 : 0
    )

    expect(first.warnings).toEqual(sorted)
  })

  it('does not mutate the caller input', () => {
    const input = individualInput(
      [participant('b', 2), participant('a', 1)],
      [
        round(2, [individualMatch(1, 'a', 'b', '1-0')]),
        round(1, [individualMatch(1, 'b', 'a', '1/2-1/2')])
      ]
    )
    const snapshot = JSON.stringify(input)

    standingsResult(input)

    expect(JSON.stringify(input)).toBe(snapshot)
  })

  it('keeps the input configuration order independent from the output array', () => {
    const base = individualInput(
      [participant('a', 1), participant('b', 2)],
      [round(1, [individualMatch(1, 'a', 'b', '1/2-1/2')])]
    )

    const first = standingsResult({
      ...base,
      config: withTieBreaks(base.config, ['BH', 'SB'])
    })
    const second = standingsResult({
      ...base,
      config: withTieBreaks(base.config, ['SB', 'BH'])
    })

    expect(first.rows.map((row) => [row.entityId, row.rank, row.scoreX2])).toEqual(
      second.rows.map((row) => [row.entityId, row.rank, row.scoreX2])
    )
    expect(first.rows[0].tieBreaks.map((value) => value.code)).toEqual(['BH', 'SB'])
    expect(second.rows[0].tieBreaks.map((value) => value.code)).toEqual(['SB', 'BH'])
  })
})

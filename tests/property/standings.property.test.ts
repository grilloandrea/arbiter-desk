import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { calculateStandings } from '../../src/core/standings/standings'
import type {
  StandingsConfig,
  StandingsInput,
  StandingsMatch,
  StandingsRound
} from '../../src/core/standings/types'
import { pointsToX2, x2ToPoints } from '../../src/shared/points'

const GAME_RESULTS = [
  '1-0',
  '0-1',
  '1/2-1/2',
  '1F-0F',
  '0F-1F',
  '0F-0F',
  'PENDING'
] as const

const TIE_BREAKS = ['BH-C1', 'BH', 'SB', 'GP', 'DE', 'WIN', 'BWG'] as const

interface TournamentSpec {
  readonly count: number
  readonly rounds: number
  readonly mode: 'INDIVIDUAL' | 'TEAM'
  readonly boardsPerTeam: number
  readonly seeds: readonly number[]
  readonly results: readonly (typeof GAME_RESULTS)[number][]
}

function shuffle<T>(items: readonly T[], seed: number): T[] {
  const result = [...items]
  let state = seed >>> 0

  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    const swap = state % (index + 1)
    const temporary = result[index]
    result[index] = result[swap]
    result[swap] = temporary
  }

  return result
}

function buildInput(spec: TournamentSpec): StandingsInput {
  const ids = Array.from({ length: spec.count }, (_value, index) => `p${index}`)
  const participants = ids.map((id, index) => ({ id, tpn: index + 1 }))
  const rounds: StandingsRound[] = []
  let resultIndex = 0

  const nextResult = (): (typeof GAME_RESULTS)[number] => {
    const value = spec.results[resultIndex % spec.results.length]
    resultIndex += 1
    return value
  }

  for (let roundNumber = 1; roundNumber <= spec.rounds; roundNumber += 1) {
    const seed = spec.seeds[(roundNumber - 1) % spec.seeds.length] + roundNumber * 7919
    const order = shuffle(ids, seed)
    const matches: StandingsMatch[] = []
    let table = 1

    for (let index = 0; index + 1 < order.length; index += 2) {
      const first = order[index]
      const second = order[index + 1]

      if (spec.mode === 'INDIVIDUAL') {
        matches.push({
          tableNumber: table,
          whiteEntityId: first,
          blackEntityId: second,
          byeType: 'NONE',
          result: nextResult()
        })
      } else {
        const games = Array.from({ length: spec.boardsPerTeam }, (_value, boardIndex) => ({
          boardNumber: boardIndex + 1,
          whitePlayerId: `${first}-w${boardIndex + 1}`,
          blackPlayerId: `${second}-b${boardIndex + 1}`,
          result: nextResult()
        }))

        matches.push({
          tableNumber: table,
          whiteEntityId: first,
          blackEntityId: second,
          byeType: 'NONE',
          games
        })
      }

      table += 1
    }

    if (order.length % 2 === 1) {
      const byeEntity = order[order.length - 1]
      const byeTypes = ['PAIRING_BYE', 'REQUESTED_BYE', 'SCHEDULED_BYE'] as const
      const byeType = byeTypes[(roundNumber + spec.count) % byeTypes.length]

      matches.push({
        tableNumber: table,
        whiteEntityId: byeEntity,
        blackEntityId: null,
        byeType
      })
    }

    rounds.push({ roundNumber, matches })
  }

  const config: StandingsConfig = {
    mode: spec.mode,
    scoringGame: spec.count % 2 === 0 ? '1-0.5-0' : '3-1-0',
    scoringMatch: spec.count % 3 === 0 ? '2-1-0' : '3-1-0',
    byePointsMode: spec.count % 2 === 0 ? 0 : 0.5,
    boardsPerTeam: spec.boardsPerTeam,
    pairingSystem: 'SWISS',
    tieBreaks: TIE_BREAKS
  }

  return { participants, rounds, config }
}

const specArb = fc.record<TournamentSpec>({
  count: fc.integer({ min: 2, max: 8 }),
  rounds: fc.integer({ min: 0, max: 4 }),
  mode: fc.constantFrom('INDIVIDUAL' as const, 'TEAM' as const),
  boardsPerTeam: fc.integer({ min: 1, max: 4 }),
  seeds: fc.array(fc.integer({ min: 0, max: 1_000_000 }), {
    minLength: 4,
    maxLength: 4
  }),
  results: fc.array(fc.constantFrom(...GAME_RESULTS), {
    minLength: 64,
    maxLength: 64
  })
})

function assertSuccessful(input: StandingsInput) {
  const outcome = calculateStandings(input)
  expect(outcome.ok).toBe(true)

  if (!outcome.ok) {
    throw new Error(outcome.error.message)
  }

  return outcome.result
}

describe('standings invariants', () => {
  it('is deterministic and independent of input ordering', () => {
    fc.assert(
      fc.property(specArb, (spec) => {
        const input = buildInput(spec)
        const first = assertSuccessful(input)
        const second = assertSuccessful(input)

        expect(second).toEqual(first)

        const reversedRounds = assertSuccessful({
          ...input,
          rounds: [...input.rounds].reverse()
        })
        expect(reversedRounds.rows).toEqual(first.rows)

        const reversedMatches = assertSuccessful({
          ...input,
          rounds: input.rounds.map((round) => ({
            ...round,
            matches: [...round.matches].reverse()
          }))
        })
        expect(reversedMatches.rows).toEqual(first.rows)

        const reversedParticipants = assertSuccessful({
          ...input,
          participants: [...input.participants].reverse()
        })
        expect(reversedParticipants.rows).toEqual(first.rows)
      }),
      { numRuns: 80, seed: 20260301 }
    )
  })

  it('keeps primary and tie-break values exact integers', () => {
    fc.assert(
      fc.property(specArb, (spec) => {
        const result = assertSuccessful(buildInput(spec))

        for (const row of result.rows) {
          expect(Number.isInteger(row.scoreX2)).toBe(true)
          expect(Number.isInteger(row.gamePointsX2)).toBe(true)

          if (row.matchPointsX2 !== null) {
            expect(Number.isInteger(row.matchPointsX2)).toBe(true)
          }

          const expectedScore = row.encounters.reduce(
            (total, encounter) =>
              total +
              (result.mode === 'TEAM'
                ? encounter.ownMatchPointsX2 ?? 0
                : encounter.ownGamePointsX2),
            0
          )

          expect(row.scoreX2).toBe(expectedScore)

          for (const value of row.tieBreaks) {
            if (value.applicable) {
              expect(Number.isInteger(value.value)).toBe(true)
            } else {
              expect(value.value).toBeNull()
            }
          }
        }
      }),
      { numRuns: 80, seed: 20260302 }
    )
  })

  it('keeps BH-C1 below BH and above zero', () => {
    fc.assert(
      fc.property(specArb, (spec) => {
        const result = assertSuccessful(buildInput(spec))

        for (const row of result.rows) {
          const bh = row.tieBreaks.find((value) => value.code === 'BH')
          const bhC1 = row.tieBreaks.find((value) => value.code === 'BH-C1')

          expect(bh?.applicable).toBe(true)
          expect(bhC1?.applicable).toBe(true)
          expect(bhC1?.value ?? 0).toBeGreaterThanOrEqual(0)
          expect(bhC1?.value ?? 0).toBeLessThanOrEqual(bh?.value ?? 0)

          if (row.encounters.length <= 1) {
            expect(bhC1?.value).toBe(0)
          }
        }
      }),
      { numRuns: 80, seed: 20260303 }
    )
  })

  it('produces a stable competition ranking with ex aequo groups', () => {
    fc.assert(
      fc.property(specArb, (spec) => {
        const result = assertSuccessful(buildInput(spec))
        const ranks = result.rows.map((row) => row.rank)

        expect([...ranks].sort((left, right) => left - right)).toEqual(ranks)
        expect(result.rows.map((row) => row.position)).toEqual(
          result.rows.map((_row, index) => index + 1)
        )

        for (const row of result.rows) {
          if (row.exAequo) {
            expect(result.rows.filter((other) => other.rank === row.rank).length).toBeGreaterThan(1)
          }
        }
      }),
      { numRuns: 80, seed: 20260304 }
    )
  })

  it('round-trips integer half-points without floating point', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), (value) => {
        expect(pointsToX2(x2ToPoints(value))).toBe(value)
      }),
      { numRuns: 200, seed: 20260305 }
    )

    fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), (value) => {
        expect(x2ToPoints(pointsToX2(value / 2))).toBe(value / 2)
      }),
      { numRuns: 200, seed: 20260306 }
    )
  })
})

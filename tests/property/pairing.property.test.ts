import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { findBestColorAssignment } from '../../src/core/pairing/colors'
import { pairRound } from '../../src/core/pairing/swiss'
import { generateBergerSchedule } from '../../src/core/pairing/berger'
import { shuffleDeterministic } from '../../src/core/utils/random'
import { pairingInput, participant } from '../helpers/pairing'
import type { Color, PairingParticipant } from '../../src/core/types'

function buildParticipants(
  count: number,
  scores: readonly number[],
  colorHistories: readonly (readonly Color[])[],
  pastPairs: readonly (readonly [number, number])[]
): PairingParticipant[] {
  const opponents = new Map<number, number[]>()

  for (const [a, b] of pastPairs) {
    if (a === b || a >= count || b >= count) {
      continue
    }

    opponents.set(a, [...(opponents.get(a) ?? []), b])
    opponents.set(b, [...(opponents.get(b) ?? []), a])
  }

  return Array.from({ length: count }, (_value, index) =>
    participant({
      id: `p${index + 1}`,
      tpn: index + 1,
      scoreX2: scores[index] ?? 0,
      colorHistory: colorHistories[index] ?? [],
      opponentIds: (opponents.get(index) ?? []).map((other) => `p${other + 1}`)
    })
  )
}

const evenCount = fc.integer({ min: 1, max: 5 }).map((half) => half * 2)
const oddCount = fc.integer({ min: 1, max: 5 }).map((half) => half * 2 + 1)
const scores = fc.array(fc.integer({ min: 0, max: 8 }), { minLength: 12, maxLength: 12 })
const colors = fc.array(
  fc.array(fc.constantFrom<Color>('W', 'B'), { minLength: 0, maxLength: 6 }),
  { minLength: 12, maxLength: 12 }
)
const pairIndices = fc.array(
  fc.tuple(fc.integer({ min: 0, max: 9 }), fc.integer({ min: 0, max: 9 })),
  { minLength: 0, maxLength: 12 }
)

describe('pairing properties', () => {
  it('covers an even field with unique participants when no hard constraint blocks pairing', () => {
    fc.assert(
      fc.property(evenCount, scores, (count, scoreValues) => {
        const outcome = pairRound(
          pairingInput(buildParticipants(count, scoreValues, [], []))
        )

        expect(outcome.ok).toBe(true)

        if (!outcome.ok) {
          return
        }

        const seen = new Set<string>()

        for (const pair of outcome.result.pairs) {
          expect(seen.has(pair.whiteEntityId)).toBe(false)
          expect(seen.has(pair.blackEntityId)).toBe(false)
          seen.add(pair.whiteEntityId)
          seen.add(pair.blackEntityId)
        }

        expect(seen.size).toBe(count)
        expect(outcome.result.pairs).toHaveLength(count / 2)
        expect(outcome.result.pairingBye).toBeNull()
      }),
      { numRuns: 80 }
    )
  })

  it('assigns one eligible bye to an odd field', () => {
    fc.assert(
      fc.property(oddCount, scores, (count, scoreValues) => {
        const participants = buildParticipants(count, scoreValues, [], [])
        const outcome = pairRound(pairingInput(participants))

        expect(outcome.ok).toBe(true)

        if (!outcome.ok) {
          return
        }

        expect(outcome.result.pairingBye).not.toBeNull()
        expect(outcome.result.pairs).toHaveLength((count - 1) / 2)

        const bye = outcome.result.pairingBye

        if (bye === null) {
          return
        }

        const byeParticipant = participants.find((entry) => entry.id === bye.entityId)
        expect(byeParticipant).toBeDefined()
        expect(byeParticipant?.hasPairingBye).toBe(false)
        expect(byeParticipant?.hasForfeitWin).toBe(false)

        const lowestScore = Math.min(...participants.map((entry) => entry.scoreX2))
        expect(byeParticipant?.scoreX2).toBe(lowestScore)
      }),
      { numRuns: 60 }
    )
  })

  it('never creates a rematch and always returns unique participants when it succeeds', () => {
    fc.assert(
      fc.property(evenCount, scores, pairIndices, (count, scoreValues, history) => {
        const participants = buildParticipants(count, scoreValues, [], history)
        const outcome = pairRound(pairingInput(participants))

        if (!outcome.ok) {
          return
        }

        const seen = new Set<string>()

        for (const pair of outcome.result.pairs) {
          const key = [pair.whiteEntityId, pair.blackEntityId].sort().join(':')
          const first = participants.find((entry) => entry.id === pair.whiteEntityId)
          const second = participants.find((entry) => entry.id === pair.blackEntityId)

          expect(first).toBeDefined()
          expect(second).toBeDefined()
          expect(first?.opponentIds).not.toContain(pair.blackEntityId)
          expect(second?.opponentIds).not.toContain(pair.whiteEntityId)
          expect(seen.has(key)).toBe(false)
          seen.add(key)
        }
      }),
      { numRuns: 80 }
    )
  })

  it('keeps every chosen pair colour-legal when no last-round exception is reported', () => {
    fc.assert(
      fc.property(evenCount, scores, colors, (count, scoreValues, colorValues) => {
        const participants = buildParticipants(count, scoreValues, colorValues, [])
        const outcome = pairRound(pairingInput(participants))

        if (!outcome.ok) {
          return
        }

        const hasException = outcome.result.warnings.some(
          (warning) => warning.code === 'COLOR_EXCEPTION'
        )

        if (hasException) {
          return
        }

        for (const pair of outcome.result.pairs) {
          const first = participants.find((entry) => entry.id === pair.whiteEntityId)
          const second = participants.find((entry) => entry.id === pair.blackEntityId)

          expect(first).toBeDefined()
          expect(second).toBeDefined()

          if (first !== undefined && second !== undefined) {
            expect(findBestColorAssignment(first, second).valid).toBe(true)
          }
        }
      }),
      { numRuns: 80 }
    )
  })

  it('is invariant to participant input permutation', () => {
    fc.assert(
      fc.property(evenCount, scores, fc.integer({ min: 0, max: 100000 }), (count, scoreValues, seed) => {
        const participants = buildParticipants(count, scoreValues, [], [])
        const shuffled = shuffleDeterministic(
          participants,
          (() => {
            let state = seed
            return () => {
              state = (state * 1664525 + 1013904223) >>> 0
              return state / 4294967296
            }
          })()
        )

        expect(pairRound(pairingInput(participants))).toEqual(
          pairRound(pairingInput(shuffled))
        )
      }),
      { numRuns: 60 }
    )
  })
})

describe('Berger properties', () => {
  it('contains every pair once per cycle and one valid bye at most', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 12 }), fc.constantFrom<1 | 2>(1, 2), (count, cycles) => {
        const participants = Array.from({ length: count }, (_value, index) => ({
          id: `p${index + 1}`,
          tpn: index + 1
        }))
        const schedule = generateBergerSchedule(participants, cycles)
        const roundsPerCycle = count % 2 === 0 ? count - 1 : count

        expect(schedule.rounds).toHaveLength(roundsPerCycle * cycles)

        for (let cycle = 0; cycle < cycles; cycle += 1) {
          const seen = new Set<string>()

          for (const round of schedule.rounds.slice(
            cycle * roundsPerCycle,
            (cycle + 1) * roundsPerCycle
          )) {
            const used = new Set<string>()

            expect(round.pairs).toHaveLength(Math.floor(count / 2))

            for (const pair of round.pairs) {
              expect(used.has(pair.whiteEntityId)).toBe(false)
              expect(used.has(pair.blackEntityId)).toBe(false)
              used.add(pair.whiteEntityId)
              used.add(pair.blackEntityId)

              const key = [pair.whiteEntityId, pair.blackEntityId].sort().join(':')
              expect(seen.has(key)).toBe(false)
              seen.add(key)
            }

            if (round.byeEntityId !== null) {
              expect(used.has(round.byeEntityId)).toBe(false)
            }
          }

          expect(seen.size).toBe((count * (count - 1)) / 2)
        }
      }),
      { numRuns: 40 }
    )
  })
})

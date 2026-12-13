import { describe, expect, it } from 'vitest'
import { generateBergerSchedule } from '../../src/core/pairing/berger'
import type { BergerRound } from '../../src/core/types'

function participants(count: number): { id: string; tpn: number }[] {
  return Array.from({ length: count }, (_value, index) => ({
    id: `p${index + 1}`,
    tpn: index + 1
  }))
}

function pairStrings(round: BergerRound): string[] {
  return round.pairs.map((pair) => `${pair.whiteEntityId}-${pair.blackEntityId}`)
}

describe('Berger schedule', () => {
  it('matches the official 3/4-player table', () => {
    const schedule = generateBergerSchedule(participants(4))

    expect(schedule.rounds.map(pairStrings)).toEqual([
      ['p1-p4', 'p2-p3'],
      ['p4-p3', 'p1-p2'],
      ['p2-p4', 'p3-p1']
    ])
  })

  it('matches the official 5/6-player table', () => {
    const schedule = generateBergerSchedule(participants(6))

    expect(schedule.rounds.map(pairStrings)).toEqual([
      ['p1-p6', 'p2-p5', 'p3-p4'],
      ['p6-p4', 'p5-p3', 'p1-p2'],
      ['p2-p6', 'p3-p1', 'p4-p5'],
      ['p6-p5', 'p1-p4', 'p2-p3'],
      ['p3-p6', 'p4-p2', 'p5-p1']
    ])
  })

  it('matches the official 7/8-player table', () => {
    const schedule = generateBergerSchedule(participants(8))

    expect(schedule.rounds[0] && pairStrings(schedule.rounds[0])).toEqual([
      'p1-p8',
      'p2-p7',
      'p3-p6',
      'p4-p5'
    ])
    expect(schedule.rounds[1] && pairStrings(schedule.rounds[1])).toEqual([
      'p8-p5',
      'p6-p4',
      'p7-p3',
      'p1-p2'
    ])
  })

  it('assigns a scheduled bye for an odd field', () => {
    const schedule = generateBergerSchedule(participants(3))

    expect(schedule.hasDummy).toBe(true)
    expect(schedule.rounds.map((round) => round.byeEntityId)).toEqual(['p1', 'p3', 'p2'])
    expect(schedule.rounds.map(pairStrings)).toEqual([
      ['p2-p3'],
      ['p1-p2'],
      ['p3-p1']
    ])
    expect(schedule.rounds.every((round) => round.byePointsX2 === 0)).toBe(true)
  })

  it('matches the 5-player and 7-player official tables with a dummy', () => {
    const five = generateBergerSchedule(participants(5))
    expect(five.rounds.map((round) => round.byeEntityId)).toEqual([
      'p1',
      'p4',
      'p2',
      'p5',
      'p3'
    ])

    const seven = generateBergerSchedule(participants(7))
    expect(seven.rounds.map((round) => round.byeEntityId)).toEqual([
      'p1',
      'p5',
      'p2',
      'p6',
      'p3',
      'p7',
      'p4'
    ])
  })

  it('produces a double cycle with reversed colours and swapped final first-cycle rounds', () => {
    const single = generateBergerSchedule(participants(6), 1)
    const double = generateBergerSchedule(participants(6), 2)

    expect(double.rounds).toHaveLength(10)

    const expectedFirstCycle = [
      ...single.rounds.slice(0, 3),
      single.rounds[4],
      single.rounds[3]
    ]

    expect(
      double.rounds.slice(0, 5).map((round) => ({
        pairs: pairStrings(round),
        byeEntityId: round.byeEntityId
      }))
    ).toEqual(
      expectedFirstCycle.map((round) => ({
        pairs: pairStrings(round),
        byeEntityId: round.byeEntityId
      }))
    )

    const modifiedFirstCycle = double.rounds.slice(0, 5)

    for (let index = 0; index < modifiedFirstCycle.length; index += 1) {
      const firstRound = modifiedFirstCycle[index]
      const secondRound = double.rounds[index + 5]

      expect(firstRound).toBeDefined()
      expect(secondRound).toBeDefined()

      if (firstRound === undefined || secondRound === undefined) {
        continue
      }

      expect(secondRound.pairs.map((pair) => `${pair.whiteEntityId}-${pair.blackEntityId}`)).toEqual(
        firstRound.pairs.map((pair) => `${pair.blackEntityId}-${pair.whiteEntityId}`)
      )
    }
  })

  it('never repeats a pair within a cycle and always uses one table per pair', () => {
    for (let count = 2; count <= 12; count += 1) {
      const field = participants(count)
      const schedule = generateBergerSchedule(field, 1)
      const seen = new Set<string>()

      for (const round of schedule.rounds) {
        expect(round.pairs).toHaveLength(Math.floor(count / 2))
        expect(round.pairs.map((pair) => pair.tableNumber)).toEqual(
          Array.from({ length: Math.floor(count / 2) }, (_value, index) => index + 1)
        )

        const roundParticipants = new Set<string>()

        for (const pair of round.pairs) {
          expect(roundParticipants.has(pair.whiteEntityId)).toBe(false)
          expect(roundParticipants.has(pair.blackEntityId)).toBe(false)
          roundParticipants.add(pair.whiteEntityId)
          roundParticipants.add(pair.blackEntityId)

          const key = [pair.whiteEntityId, pair.blackEntityId].sort().join(':')
          expect(seen.has(key)).toBe(false)
          seen.add(key)
        }

        if (round.byeEntityId !== null) {
          expect(roundParticipants.has(round.byeEntityId)).toBe(false)
        }
      }

      expect(schedule.rounds).toHaveLength(count % 2 === 0 ? count - 1 : count)
    }
  })

  it('validates duplicate ids and TPNs', () => {
    expect(() =>
      generateBergerSchedule([
        { id: 'a', tpn: 1 },
        { id: 'a', tpn: 2 }
      ])
    ).toThrow(/duplicate/i)

    expect(() =>
      generateBergerSchedule([
        { id: 'a', tpn: 1 },
        { id: 'b', tpn: 1 }
      ])
    ).toThrow(/duplicate/i)
  })
})

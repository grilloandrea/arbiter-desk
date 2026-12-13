import { describe, expect, it } from 'vitest'
import {
  computeAvailability,
  createPairingByeAward,
  selectPairingBye
} from '../../src/core/pairing/availability'
import { pairingConfig, participant } from '../helpers/pairing'

describe('availability and synthetic byes', () => {
  it('filters inactive, withdrawn, future and paused participants', () => {
    const participants = [
      participant({ id: 'active', tpn: 1 }),
      participant({ id: 'inactive', tpn: 2, isActive: false }),
      participant({ id: 'withdrawn', tpn: 3, isWithdrawn: true }),
      participant({ id: 'future', tpn: 4, entryRound: 4 }),
      participant({ id: 'paused', tpn: 5, pausedRounds: [3] })
    ]

    const availability = computeAvailability(
      participants,
      3,
      pairingConfig({ byePointsMode: 0.5 })
    )

    expect(availability.active.map((entry) => entry.id)).toEqual(['active'])
    expect(availability.requestedByes).toEqual([
      {
        entityId: 'paused',
        roundNumber: 3,
        reason: 'PAUSED',
        pointsX2: 1,
        boardPointsX2: 0
      }
    ])
  })

  it('emits zero-point late-entry byes for rounds before entry', () => {
    const availability = computeAvailability(
      [
        participant({ id: 'late', tpn: 5, entryRound: 3, scoreX2: 0 }),
        participant({ id: 'regular', tpn: 1 })
      ],
      3,
      pairingConfig({ byePointsMode: 0.5 })
    )

    expect(availability.active.map((entry) => entry.id)).toEqual(['regular', 'late'])
    expect(availability.requestedByes).toEqual([
      {
        entityId: 'late',
        roundNumber: 1,
        reason: 'LATE_ENTRY',
        pointsX2: 0,
        boardPointsX2: 0
      },
      {
        entityId: 'late',
        roundNumber: 2,
        reason: 'LATE_ENTRY',
        pointsX2: 0,
        boardPointsX2: 0
      }
    ])
  })

  it('does not duplicate historical late-entry byes on later rounds', () => {
    const availability = computeAvailability(
      [participant({ id: 'late', tpn: 5, entryRound: 2 })],
      4,
      pairingConfig()
    )

    expect(availability.active.map((entry) => entry.id)).toEqual(['late'])
    expect(availability.requestedByes).toEqual([])
  })

  it('selects the lowest score, then highest TPN, among eligible players', () => {
    const bye = selectPairingBye([
      participant({ id: 'high-score', tpn: 1, scoreX2: 3 }),
      participant({ id: 'low-tpn', tpn: 2, scoreX2: 1 }),
      participant({ id: 'high-tpn', tpn: 8, scoreX2: 1 }),
      participant({ id: 'already-bye', tpn: 9, scoreX2: 0, hasPairingBye: true }),
      participant({ id: 'forfeit-win', tpn: 10, scoreX2: 0, hasForfeitWin: true })
    ])

    expect(bye?.id).toBe('high-tpn')
  })

  it('returns null when no participant is bye-eligible', () => {
    const bye = selectPairingBye([
      participant({ id: 'a', tpn: 1, hasPairingBye: true }),
      participant({ id: 'b', tpn: 2, hasForfeitWin: true })
    ])

    expect(bye).toBeNull()
  })

  it('awards the individual and team pairing bye with the documented points', () => {
    const byePlayer = participant({ id: 'p', tpn: 1 })

    expect(createPairingByeAward(byePlayer, pairingConfig())).toEqual({
      entityId: 'p',
      pointsX2: 2,
      boardPointsX2: 2
    })

    expect(
      createPairingByeAward(
        byePlayer,
        pairingConfig({ mode: 'TEAM', boardsPerTeam: 7 })
      )
    ).toEqual({
      entityId: 'p',
      pointsX2: 4,
      boardPointsX2: 7
    })
  })
})

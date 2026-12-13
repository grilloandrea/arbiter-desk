import { describe, expect, it } from 'vitest'
import { pairRound } from '../../src/core/pairing/swiss'
import { pairingConfig, pairingInput, participant } from '../helpers/pairing'

describe('Swiss round one', () => {
  it('pairs S1 against S2 and alternates the initial colour by table', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1 }),
          participant({ id: 'p2', tpn: 2 }),
          participant({ id: 'p3', tpn: 3 }),
          participant({ id: 'p4', tpn: 4 })
        ],
        {
          roundNumber: 1,
          config: pairingConfig({ totalRounds: 5, initialColor: 'W' })
        }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairs).toEqual([
        expect.objectContaining({
          tableNumber: 1,
          whiteEntityId: 'p1',
          blackEntityId: 'p3'
        }),
        expect.objectContaining({
          tableNumber: 2,
          whiteEntityId: 'p4',
          blackEntityId: 'p2'
        })
      ])
      expect(outcome.result.pairingBye).toBeNull()
    }
  })

  it('assigns a pairing bye to the lowest score and highest TPN', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1, scoreX2: 2 }),
          participant({ id: 'p2', tpn: 2, scoreX2: 2 }),
          participant({ id: 'p3', tpn: 3, scoreX2: 0 }),
          participant({ id: 'p4', tpn: 4, scoreX2: 0 }),
          participant({ id: 'p5', tpn: 5, scoreX2: 0 })
        ],
        {
          roundNumber: 1,
          config: pairingConfig({ totalRounds: 5 })
        }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairingBye).toEqual({
        entityId: 'p5',
        pointsX2: 2,
        boardPointsX2: 2
      })
      expect(outcome.result.pairs).toHaveLength(2)
      expect(outcome.result.warnings.some((warning) => warning.code === 'PAIRING_BYE_ASSIGNED')).toBe(true)
    }
  })

  it('returns BYE_ELIGIBILITY_EXHAUSTED instead of assigning a second bye', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1, scoreX2: 0, hasPairingBye: true }),
          participant({ id: 'p2', tpn: 2, scoreX2: 0, hasForfeitWin: true }),
          participant({ id: 'p3', tpn: 3, scoreX2: 0, hasPairingBye: true })
        ],
        { roundNumber: 1 }
      )
    )

    expect(outcome.ok).toBe(false)

    if (!outcome.ok) {
      expect(outcome.error.code).toBe('BYE_ELIGIBILITY_EXHAUSTED')
    }
  })
})

describe('availability integration in pairRound', () => {
  it('excludes paused players and emits the configured requested bye', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1 }),
          participant({ id: 'p2', tpn: 2 }),
          participant({ id: 'p3', tpn: 3 }),
          participant({ id: 'p4', tpn: 4 }),
          participant({ id: 'p5', tpn: 5, pausedRounds: [2] })
        ],
        {
          roundNumber: 2,
          config: pairingConfig({ totalRounds: 5, byePointsMode: 0.5 })
        }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairs).toHaveLength(2)
      expect(outcome.result.pairingBye).toBeNull()
      expect(outcome.result.requestedByes).toEqual([
        {
          entityId: 'p5',
          roundNumber: 2,
          reason: 'PAUSED',
          pointsX2: 1,
          boardPointsX2: 0
        }
      ])
    }
  })

  it('includes a late entrant and emits zero-point historical byes', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1 }),
          participant({ id: 'p2', tpn: 2 }),
          participant({ id: 'p3', tpn: 3 }),
          participant({ id: 'p4', tpn: 4 }),
          participant({ id: 'late', tpn: 5, entryRound: 2 })
        ],
        { roundNumber: 2 }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairs).toHaveLength(2)
      expect(outcome.result.pairingBye?.entityId).toBe('late')
      expect(outcome.result.requestedByes).toContainEqual({
        entityId: 'late',
        roundNumber: 1,
        reason: 'LATE_ENTRY',
        pointsX2: 0,
        boardPointsX2: 0
      })
    }
  })
})

describe('weighted Swiss pairing', () => {
  it('never creates a rematch', () => {
    const outcome = pairRound(
      pairingInput([
        participant({ id: 'p1', tpn: 1, scoreX2: 2, opponentIds: ['p2'] }),
        participant({ id: 'p2', tpn: 2, scoreX2: 2, opponentIds: ['p1'] }),
        participant({ id: 'p3', tpn: 3, scoreX2: 2, opponentIds: ['p4'] }),
        participant({ id: 'p4', tpn: 4, scoreX2: 2, opponentIds: ['p3'] })
      ])
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      for (const pair of outcome.result.pairs) {
        const key = [pair.whiteEntityId, pair.blackEntityId].sort().join(':')
        expect(['p1:p2', 'p3:p4']).not.toContain(key)
      }
    }
  })

  it('returns a structured error when every possible pair is a rematch', () => {
    const all = ['p1', 'p2', 'p3', 'p4']
    const participants = all.map((id, index) =>
      participant({
        id,
        tpn: index + 1,
        scoreX2: 2,
        opponentIds: all.filter((other) => other !== id)
      })
    )

    const outcome = pairRound(pairingInput(participants))

    expect(outcome.ok).toBe(false)

    if (!outcome.ok) {
      expect(outcome.error.code).toBe('NO_VALID_PAIRING')
      expect(outcome.error.details['rematchBlocked']).toBeGreaterThan(0)
    }
  })

  it('keeps score groups together when a legal perfect matching exists', () => {
    const outcome = pairRound(
      pairingInput([
        participant({ id: 'p1', tpn: 1, scoreX2: 4 }),
        participant({ id: 'p2', tpn: 2, scoreX2: 4 }),
        participant({ id: 'p3', tpn: 3, scoreX2: 2 }),
        participant({ id: 'p4', tpn: 4, scoreX2: 2 }),
        participant({ id: 'p5', tpn: 5, scoreX2: 0 }),
        participant({ id: 'p6', tpn: 6, scoreX2: 0 })
      ])
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairs.every((pair) => pair.scoreGapX2 === 0)).toBe(true)
      expect(outcome.result.pairs.map((pair) => `${pair.whiteEntityId}-${pair.blackEntityId}`)).toEqual([
        'p1-p2',
        'p3-p4',
        'p5-p6'
      ])
    }
  })

  it('is deterministic for permuted participant input', () => {
    const participants = [
      participant({ id: 'p1', tpn: 1, scoreX2: 3 }),
      participant({ id: 'p2', tpn: 2, scoreX2: 3 }),
      participant({ id: 'p3', tpn: 3, scoreX2: 1 }),
      participant({ id: 'p4', tpn: 4, scoreX2: 1 }),
      participant({ id: 'p5', tpn: 5, scoreX2: 0 }),
      participant({ id: 'p6', tpn: 6, scoreX2: 0 })
    ]

    const first = pairRound(pairingInput(participants))
    const second = pairRound(pairingInput([...participants].reverse()))

    expect(first).toEqual(second)
  })

  it('fails without a colour exception outside the last round', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1, colorHistory: ['B', 'B'] }),
          participant({ id: 'p2', tpn: 2, colorHistory: ['B', 'B'] })
        ],
        {
          roundNumber: 2,
          config: pairingConfig({ totalRounds: 3 })
        }
      )
    )

    expect(outcome.ok).toBe(false)

    if (!outcome.ok) {
      expect(outcome.error.code).toBe('NO_VALID_PAIRING')
      expect(outcome.error.details['exceptionPassAttempted']).toBe(false)
    }
  })

  it('allows a minimal last-round colour exception and reports it', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1, colorHistory: ['B', 'B'] }),
          participant({ id: 'p2', tpn: 2, colorHistory: ['B', 'B'] })
        ],
        {
          roundNumber: 2,
          config: pairingConfig({ totalRounds: 2 })
        }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairs).toHaveLength(1)
      expect(outcome.result.warnings.some((warning) => warning.code === 'COLOR_EXCEPTION')).toBe(true)
    }
  })

  it('does not allow a last-round exception when explicitly disabled', () => {
    const outcome = pairRound(
      pairingInput(
        [
          participant({ id: 'p1', tpn: 1, colorHistory: ['B', 'B'] }),
          participant({ id: 'p2', tpn: 2, colorHistory: ['B', 'B'] })
        ],
        {
          roundNumber: 2,
          config: pairingConfig({
            totalRounds: 2,
            allowLastRoundColorExceptions: false
          })
        }
      )
    )

    expect(outcome.ok).toBe(false)
  })

  it('reports a double float when the only legal cross-group pairing repeats the direction', () => {
    const outcome = pairRound(
      pairingInput([
        participant({
          id: 'p1',
          tpn: 1,
          scoreX2: 4,
          opponentIds: ['p2'],
          lastFloat: 'DOWN'
        }),
        participant({
          id: 'p2',
          tpn: 2,
          scoreX2: 4,
          opponentIds: ['p1'],
          lastFloat: 'DOWN'
        }),
        participant({
          id: 'p3',
          tpn: 3,
          scoreX2: 2,
          opponentIds: ['p4'],
          lastFloat: 'UP'
        }),
        participant({
          id: 'p4',
          tpn: 4,
          scoreX2: 2,
          opponentIds: ['p3'],
          lastFloat: 'UP'
        })
      ])
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.warnings.some((warning) => warning.code === 'DOUBLE_FLOAT')).toBe(true)
    }
  })

  it('awards the team pairing bye with match and board points', () => {
    const outcome = pairRound(
      pairingInput(
        Array.from({ length: 5 }, (_value, index) =>
          participant({ id: `t${index + 1}`, tpn: index + 1 })
        ),
        {
          roundNumber: 1,
          config: pairingConfig({
            mode: 'TEAM',
            totalRounds: 5,
            boardsPerTeam: 7
          })
        }
      )
    )

    expect(outcome.ok).toBe(true)

    if (outcome.ok) {
      expect(outcome.result.pairingBye).toEqual({
        entityId: 't5',
        pointsX2: 4,
        boardPointsX2: 7
      })
    }
  })
})

describe('pairing validation', () => {
  it('rejects team mode without boardsPerTeam', () => {
    const outcome = pairRound(
      pairingInput([participant({ id: 't1', tpn: 1 })], {
        roundNumber: 1,
        config: pairingConfig({ mode: 'TEAM' })
      })
    )

    expect(outcome.ok).toBe(false)

    if (!outcome.ok) {
      expect(outcome.error.code).toBe('INVALID_INPUT')
    }
  })

  it('rejects duplicate TPNs and negative scores', () => {
    expect(
      pairRound(
        pairingInput([
          participant({ id: 'p1', tpn: 1 }),
          participant({ id: 'p2', tpn: 1 })
        ])
      )
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })

    expect(
      pairRound(
        pairingInput([participant({ id: 'p1', tpn: 1, scoreX2: -1 })])
      )
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
  })

  it('rejects an out-of-range round', () => {
    expect(
      pairRound(
        pairingInput([participant({ id: 'p1', tpn: 1 })], {
          roundNumber: 6,
          config: pairingConfig({ totalRounds: 5 })
        })
      )
    ).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
  })
})

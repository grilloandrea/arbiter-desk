import { describe, expect, it } from 'vitest'
import type { RoundParticipantView } from '../../src/shared/domain'
import {
  draftParticipantLabel,
  eligibleDraftParticipants,
  normalizeDraftRows,
  updateDraftRowSelection,
  validateDraftRows,
  type DraftPairingRow
} from '../../src/renderer/src/lib/draftPairings'

function participant(
  id: string,
  tpn: number,
  overrides: Partial<RoundParticipantView> = {}
): RoundParticipantView {
  return {
    id,
    displayName: `Giocatore ${tpn}`,
    tpn,
    rosterOrder: null,
    teamId: null,
    isActive: true,
    isWithdrawn: false,
    pausedRounds: [],
    entryRound: 1,
    scoreX2: 0,
    ...overrides
  }
}

function rowsFixture(): DraftPairingRow[] {
  return [
    {
      tableNumber: 2,
      byeType: 'NONE',
      whiteEntityId: 'p3',
      blackEntityId: 'p4'
    },
    {
      tableNumber: 1,
      byeType: 'NONE',
      whiteEntityId: 'p1',
      blackEntityId: 'p2'
    },
    {
      tableNumber: 3,
      byeType: 'PAIRING_BYE',
      whiteEntityId: 'p5',
      blackEntityId: null
    }
  ]
}

describe('draft pairing row helper', () => {
  it('normalizes rows while preserving table numbers, bye types and untouched rows', () => {
    const rows = rowsFixture()
    const normalized = normalizeDraftRows(rows)

    expect(normalized.map((row) => row.tableNumber)).toEqual([1, 2, 3])
    expect(normalized[0]).toEqual(rows[1])
    expect(normalized[1]).toEqual(rows[0])
    expect(normalized[2]).toEqual(rows[2])

    const validation = validateDraftRows(rows)

    expect(validation.ok).toBe(true)

    if (validation.ok) {
      expect(validation.pairings).toEqual([
        {
          tableNumber: 1,
          whiteEntityId: 'p1',
          blackEntityId: 'p2',
          byeType: 'NONE'
        },
        {
          tableNumber: 2,
          whiteEntityId: 'p3',
          blackEntityId: 'p4',
          byeType: 'NONE'
        },
        {
          tableNumber: 3,
          whiteEntityId: 'p5',
          blackEntityId: null,
          byeType: 'PAIRING_BYE'
        }
      ])
    }
  })

  it('keeps bye rows single-sided without changing their bye type', () => {
    const normalized = normalizeDraftRows([
      {
        tableNumber: 4,
        byeType: 'SCHEDULED_BYE',
        whiteEntityId: 'p4',
        blackEntityId: 'p9'
      }
    ])

    expect(normalized).toEqual([
      {
        tableNumber: 4,
        byeType: 'SCHEDULED_BYE',
        whiteEntityId: 'p4',
        blackEntityId: null
      }
    ])
  })

  it('blocks missing selections and self-pairings with Italian messages', () => {
    const missing = validateDraftRows([
      { tableNumber: 1, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: null }
    ])
    expect(missing.ok).toBe(false)
    if (!missing.ok) {
      expect(missing.issue.code).toBe('MISSING_SELECTION')
      expect(missing.issue.tableNumber).toBe(1)
      expect(missing.issue.message).toContain('Tavolo 1')
    }

    const missingWhite = validateDraftRows([
      { tableNumber: 2, byeType: 'NONE', whiteEntityId: null, blackEntityId: 'p2' }
    ])
    expect(missingWhite.ok).toBe(false)
    if (!missingWhite.ok) {
      expect(missingWhite.issue.code).toBe('MISSING_SELECTION')
      expect(missingWhite.issue.tableNumber).toBe(2)
    }

    const selfPairing = validateDraftRows([
      { tableNumber: 3, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: 'p1' }
    ])
    expect(selfPairing.ok).toBe(false)
    if (!selfPairing.ok) {
      expect(selfPairing.issue.code).toBe('SELF_PAIRING')
      expect(selfPairing.issue.tableNumber).toBe(3)
      expect(selfPairing.issue.message).toContain('Tavolo 3')
    }

    const missingBye = validateDraftRows([
      { tableNumber: 4, byeType: 'PAIRING_BYE', whiteEntityId: null, blackEntityId: null }
    ])
    expect(missingBye.ok).toBe(false)
    if (!missingBye.ok) {
      expect(missingBye.issue.code).toBe('MISSING_BYE_PARTICIPANT')
      expect(missingBye.issue.tableNumber).toBe(4)
      expect(missingBye.issue.message).toContain('Tavolo 4')
    }
  })

  it('blocks a participant duplicated across tables or between a match and a bye', () => {
    const acrossTables = validateDraftRows([
      { tableNumber: 1, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: 'p2' },
      { tableNumber: 2, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: 'p3' }
    ])
    expect(acrossTables.ok).toBe(false)
    if (!acrossTables.ok) {
      expect(acrossTables.issue.code).toBe('DUPLICATE_PARTICIPANT')
      expect(acrossTables.issue.tableNumber).toBe(2)
      expect(acrossTables.issue.message).toContain('Tavolo 2')
      expect(acrossTables.issue.message).not.toContain('p1')
    }

    const blackDuplicate = validateDraftRows([
      { tableNumber: 1, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: 'p2' },
      { tableNumber: 2, byeType: 'NONE', whiteEntityId: 'p3', blackEntityId: 'p2' }
    ])
    expect(blackDuplicate.ok).toBe(false)
    if (!blackDuplicate.ok) {
      expect(blackDuplicate.issue.code).toBe('DUPLICATE_PARTICIPANT')
      expect(blackDuplicate.issue.tableNumber).toBe(2)
    }

    const matchAndBye = validateDraftRows([
      { tableNumber: 1, byeType: 'NONE', whiteEntityId: 'p1', blackEntityId: 'p2' },
      { tableNumber: 2, byeType: 'PAIRING_BYE', whiteEntityId: 'p1', blackEntityId: null }
    ])
    expect(matchAndBye.ok).toBe(false)
    if (!matchAndBye.ok) {
      expect(matchAndBye.issue.code).toBe('DUPLICATE_PARTICIPANT')
      expect(matchAndBye.issue.tableNumber).toBe(2)
    }

    const byeAndMatch = validateDraftRows([
      { tableNumber: 1, byeType: 'PAIRING_BYE', whiteEntityId: 'p1', blackEntityId: null },
      { tableNumber: 2, byeType: 'NONE', whiteEntityId: 'p2', blackEntityId: 'p1' }
    ])
    expect(byeAndMatch.ok).toBe(false)
    if (!byeAndMatch.ok) {
      expect(byeAndMatch.issue.code).toBe('DUPLICATE_PARTICIPANT')
      expect(byeAndMatch.issue.tableNumber).toBe(2)
    }
  })

  it('accepts a valid swap between two tables and leaves the bye unchanged', () => {
    let rows = rowsFixture()
    rows = updateDraftRowSelection(rows, 1, { whiteEntityId: 'p3' })
    rows = updateDraftRowSelection(rows, 2, { whiteEntityId: 'p1' })

    const validation = validateDraftRows(rows)

    expect(validation.ok).toBe(true)

    if (validation.ok) {
      expect(validation.pairings).toEqual([
        {
          tableNumber: 1,
          whiteEntityId: 'p3',
          blackEntityId: 'p2',
          byeType: 'NONE'
        },
        {
          tableNumber: 2,
          whiteEntityId: 'p1',
          blackEntityId: 'p4',
          byeType: 'NONE'
        },
        {
          tableNumber: 3,
          whiteEntityId: 'p5',
          blackEntityId: null,
          byeType: 'PAIRING_BYE'
        }
      ])
    }
  })

  it('offers only eligible participants for the round and formats labels without UUIDs', () => {
    const participants = [
      participant('uuid-player-1', 1),
      participant('uuid-player-2', 2, { pausedRounds: [2] }),
      participant('uuid-player-3', 3, { isWithdrawn: true }),
      participant('uuid-player-4', 4, { isActive: false }),
      participant('uuid-player-5', 5, { entryRound: 3 }),
      participant('uuid-player-6', 6, { entryRound: 2 }),
      participant('uuid-player-7', 7, { pausedRounds: [2], isWithdrawn: true })
    ]

    const available = eligibleDraftParticipants(participants, 2)
    expect(available.map((entry) => entry.id)).toEqual([
      'uuid-player-1',
      'uuid-player-6'
    ])
    expect(available.map(draftParticipantLabel)).toEqual([
      '1 · Giocatore 1',
      '6 · Giocatore 6'
    ])

    const requestedByes = eligibleDraftParticipants(participants, 2, 'REQUESTED_BYE')
    expect(requestedByes.map((entry) => entry.id)).toEqual(['uuid-player-2'])

    const label = draftParticipantLabel({
      tpn: 7,
      displayName: 'Rossi Mario'
    })
    expect(label).toBe('7 · Rossi Mario')
    expect(label).not.toContain('uuid')
    expect(label).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i)
  })
})

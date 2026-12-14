import { describe, expect, it } from 'vitest'
import type { TournamentUpdatedEvent } from '../../src/shared/domain'
import {
  projectorEventNeedsReload,
  projectorScopesForEvent
} from '../../src/shared/projector'

function event(
  overrides: Partial<TournamentUpdatedEvent> = {}
): TournamentUpdatedEvent {
  return {
    tournamentId: 'tour-1',
    revision: 5,
    scope: 'ROUNDS',
    reason: 'ROUND_RESULT_ENTERED',
    ...overrides
  }
}

describe('projector event synchronisation', () => {
  it('maps committed scopes to the minimum projector scopes', () => {
    expect(projectorScopesForEvent(event({ scope: 'BACKUP', reason: 'BACKUP_CREATED' }))).toEqual([])
    expect(projectorScopesForEvent(event({ scope: 'EXPORT', reason: 'EXPORTED' }))).toEqual([])
    expect(
      projectorScopesForEvent(event({ scope: 'PLAYERS', reason: 'PLAYER_UPDATED' }))
    ).toEqual(['PAIRINGS', 'STANDINGS'])
    expect(
      projectorScopesForEvent(event({ scope: 'TEAMS', reason: 'TEAM_UPDATED' }))
    ).toEqual(['PAIRINGS', 'STANDINGS'])
    expect(
      projectorScopesForEvent(event({ scope: 'IMPORT', reason: 'IMPORTED' }))
    ).toEqual(['PAIRINGS', 'STANDINGS'])
    expect(
      projectorScopesForEvent(event({ scope: 'STATUS', reason: 'STATUS_CHANGED' }))
    ).toEqual(['TOURNAMENT'])
    expect(
      projectorScopesForEvent(event({ scope: 'SETTINGS', reason: 'SETTINGS_UPDATED' }))
    ).toEqual(['TOURNAMENT', 'STANDINGS'])
    expect(projectorScopesForEvent(event({ scope: 'ROUNDS' }))).toEqual([
      'TOURNAMENT',
      'PAIRINGS',
      'STANDINGS'
    ])
    expect(projectorScopesForEvent(event({ scope: 'RESTORE', reason: 'BACKUP_RESTORED' }))).toBeNull()
    expect(projectorScopesForEvent(event({ scope: 'TOURNAMENT', reason: 'CLOSED' }))).toBeNull()
  })

  it('ignores stale revisions and forces a full reload on close or tournament change', () => {
    const snapshot = { tournamentId: 'tour-1', revision: 10 }

    expect(projectorEventNeedsReload(event({ revision: 10 }), snapshot)).toBe('IGNORE')
    expect(projectorEventNeedsReload(event({ revision: 9 }), snapshot)).toBe('IGNORE')
    expect(projectorEventNeedsReload(event({ revision: 11 }), snapshot)).toBe('PARTIAL')
    expect(
      projectorEventNeedsReload(
        event({ revision: 11, scope: 'BACKUP', reason: 'MANUAL_BACKUP' }),
        snapshot
      )
    ).toBe('NONE')
    expect(
      projectorEventNeedsReload(
        event({ revision: 11, scope: 'RESTORE', reason: 'BACKUP_RESTORED' }),
        snapshot
      )
    ).toBe('FULL')
    expect(
      projectorEventNeedsReload(event({ revision: 3, tournamentId: 'tour-2' }), snapshot)
    ).toBe('FULL')
    expect(
      projectorEventNeedsReload(
        event({ revision: 10, reason: 'CLOSED', scope: 'TOURNAMENT' }),
        snapshot
      )
    ).toBe('FULL')
    expect(projectorEventNeedsReload(event({ revision: 11 }), null)).toBe('FULL')
  })
})

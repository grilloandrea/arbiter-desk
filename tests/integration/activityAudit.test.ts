import { describe, expect, it } from 'vitest'
import { createTempWorkspace, playerDraft, tournamentSettings } from '../helpers/database'

describe('tournament activity log', () => {
  it('lists entries newest first with pagination and parsed payloads without writing', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Attività' }),
        workspace.databasePath
      )
      await workspace.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      await workspace.players.create(playerDraft('Anna', 'Verdi', { tpn: 2 }))
      await workspace.tournaments.updateSettings(tournamentSettings({ name: 'Attività 2026' }))

      const before = await workspace.session.getSnapshot()
      const database = workspace.manager.requireConnection()
      const rawBefore = database
        .prepare('SELECT COUNT(*) AS count, MAX(revision) AS maxRevision FROM audit_log')
        .get() as { count: number; maxRevision: number }
      const eventsBefore = workspace.events.length

      const firstPage = await workspace.tournaments.listAudit({ offset: 0, limit: 2 })

      expect(firstPage.total).toBe(4)
      expect(firstPage.offset).toBe(0)
      expect(firstPage.limit).toBe(2)
      expect(firstPage.revision).toBe(4)
      expect(firstPage.entries.map((entry) => entry.revision)).toEqual([4, 3])
      expect(firstPage.entries.map((entry) => entry.action)).toEqual([
        'TOURNAMENT_SETTINGS_UPDATED',
        'PLAYER_CREATED'
      ])
      expect(firstPage.entries[0]).toMatchObject({
        entityType: 'TOURNAMENT',
        entityId: before?.tournament.id,
        payload: { settings: { name: 'Attività 2026' } }
      })
      expect(firstPage.entries[1].payload).toMatchObject({
        draft: { firstName: 'Anna', lastName: 'Verdi' }
      })
      expect(firstPage.entries.every((entry) => typeof entry.id === 'string' && entry.id !== '')).toBe(
        true
      )
      expect(typeof firstPage.entries[0].createdAt).toBe('string')

      const secondPage = await workspace.tournaments.listAudit({ offset: 2, limit: 2 })
      expect(secondPage.total).toBe(4)
      expect(secondPage.entries.map((entry) => entry.revision)).toEqual([2, 1])
      expect(secondPage.entries.map((entry) => entry.action)).toEqual([
        'PLAYER_CREATED',
        'TOURNAMENT_CREATED'
      ])

      const emptyPage = await workspace.tournaments.listAudit({ offset: 4, limit: 2 })
      expect(emptyPage.entries).toEqual([])
      expect(emptyPage.total).toBe(4)

      const defaults = await workspace.tournaments.listAudit()
      expect(defaults.offset).toBe(0)
      expect(defaults.limit).toBe(50)
      expect(defaults.entries.map((entry) => entry.revision)).toEqual([4, 3, 2, 1])

      const after = await workspace.session.getSnapshot()
      const rawAfter = database
        .prepare('SELECT COUNT(*) AS count, MAX(revision) AS maxRevision FROM audit_log')
        .get() as { count: number; maxRevision: number }

      expect(after?.tournament.revision).toBe(before?.tournament.revision)
      expect(after?.tournament.updatedAt).toBe(before?.tournament.updatedAt)
      expect(rawAfter).toEqual(rawBefore)
      expect(workspace.events).toHaveLength(eventsBefore)
    } finally {
      workspace.cleanup()
    }
  })

  it('returns null for malformed payload JSON without throwing', async () => {
    const workspace = createTempWorkspace()

    try {
      const snapshot = await workspace.tournaments.create(
        tournamentSettings({ name: 'Payload non valido' }),
        workspace.databasePath
      )
      const database = workspace.manager.requireConnection()
      database
        .prepare(
          `INSERT INTO audit_log (
            id, tournament_id, revision, action, entity_type, entity_id, payload_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          'malformed-audit-row',
          snapshot.tournament.id,
          2,
          'LEGACY_EVENT',
          null,
          null,
          '{not valid json',
          new Date().toISOString()
        )

      const result = await workspace.tournaments.listAudit({ offset: 0, limit: 10 })

      expect(result.total).toBe(2)
      expect(result.entries[0]).toMatchObject({
        id: 'malformed-audit-row',
        revision: 2,
        action: 'LEGACY_EVENT',
        entityType: null,
        entityId: null,
        payload: null
      })
    } finally {
      workspace.cleanup()
    }
  })

  it('rejects invalid pagination and requires an open tournament', async () => {
    const workspace = createTempWorkspace()

    try {
      await expect(workspace.tournaments.listAudit()).rejects.toMatchObject({
        code: 'NO_TOURNAMENT'
      })

      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)

      await expect(
        workspace.tournaments.listAudit({ offset: -1 })
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
      await expect(
        workspace.tournaments.listAudit({ offset: 1.5 })
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
      await expect(
        workspace.tournaments.listAudit({ limit: 0 })
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
      await expect(
        workspace.tournaments.listAudit({ limit: 201 })
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' })
    } finally {
      workspace.cleanup()
    }
  })
})

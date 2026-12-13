import { describe, expect, it } from 'vitest'
import { createTempWorkspace, playerDraft, tournamentSettings } from '../helpers/database'

describe('tournament service', () => {
  it('creates, audits, updates settings and records recent files', async () => {
    const workspace = createTempWorkspace()

    try {
      const snapshot = await workspace.tournaments.create(
        tournamentSettings({ name: 'Provinciale', boardsPerTeam: 6 }),
        workspace.databasePath
      )

      expect(snapshot.tournament.name).toBe('Provinciale')
      expect(snapshot.tournament.revision).toBe(1)
      expect(snapshot.tournament.status).toBe('SETUP')
      expect(workspace.events.at(-1)).toMatchObject({
        scope: 'TOURNAMENT',
        reason: 'CREATED',
        revision: 1
      })

      const recent = workspace.preferences.get().recentTournaments
      expect(recent).toHaveLength(1)
      expect(recent[0].name).toBe('Provinciale')
      expect(recent[0].missing).toBe(false)

      const updated = await workspace.tournaments.updateSettings(
        tournamentSettings({ name: 'Provinciale 2026', boardsPerTeam: 5 })
      )

      expect(updated.revision).toBe(2)
      expect(workspace.events.at(-1)).toMatchObject({
        scope: 'SETTINGS',
        reason: 'SETTINGS_UPDATED',
        revision: 2
      })

      const after = await workspace.session.getSnapshot()
      expect(after?.tournament.name).toBe('Provinciale 2026')
      expect(after?.tournament.boardsPerTeam).toBe(5)

      const audit = workspace.manager
        .requireConnection()
        .prepare('SELECT action, revision FROM audit_log ORDER BY revision')
        .all() as { action: string; revision: number }[]
      expect(audit).toEqual([
        { action: 'TOURNAMENT_CREATED', revision: 1 },
        { action: 'TOURNAMENT_SETTINGS_UPDATED', revision: 2 }
      ])

      const settings = await workspace.tournaments.readSettings(recent[0].id)
      expect(settings.name).toBe('Provinciale 2026')
    } finally {
      workspace.cleanup()
    }
  })

  it('requires participants before activation and locks settings afterwards', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)

      await expect(workspace.tournaments.setStatus('ACTIVE')).rejects.toMatchObject({
        code: 'NOT_ENOUGH_PARTICIPANTS'
      })

      await workspace.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      await workspace.players.create(playerDraft('Luca', 'Bianchi', { tpn: 2 }))

      const active = await workspace.tournaments.setStatus('ACTIVE')
      expect(active.revision).toBe(4)
      expect(workspace.preferences.get().recentTournaments[0].status).toBe('ACTIVE')

      await expect(
        workspace.tournaments.updateSettings(tournamentSettings({ name: 'Bloccato' }))
      ).rejects.toMatchObject({ code: 'TOURNAMENT_LOCKED' })

      const completed = await workspace.tournaments.setStatus('COMPLETED')
      expect(completed.revision).toBe(5)

      const reopened = await workspace.tournaments.setStatus('ACTIVE')
      expect(reopened.revision).toBe(6)

      expect(workspace.events.filter((event) => event.scope === 'STATUS')).toHaveLength(3)
    } finally {
      workspace.cleanup()
    }
  })

  it('closes and reopens a recent tournament without losing data', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Persistente' }),
        workspace.databasePath
      )
      await workspace.players.create(playerDraft('Anna', 'Verdi', { tpn: 1 }))

      const recentId = workspace.preferences.get().recentTournaments[0].id
      const closeResult = await workspace.tournaments.close()
      expect(closeResult).toBe(true)
      expect(await workspace.session.getSnapshot()).toBeNull()
      expect(workspace.events.at(-1)).toMatchObject({ reason: 'CLOSED' })

      const reopened = await workspace.tournaments.openRecent(recentId)
      expect(reopened.tournament.name).toBe('Persistente')
      expect(reopened.players).toHaveLength(1)
      expect(workspace.events.at(-1)).toMatchObject({ reason: 'OPENED' })
    } finally {
      workspace.cleanup()
    }
  })

  it('does not emit an event when a mutation fails', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const before = workspace.events.length

      await expect(workspace.tournaments.setStatus('ACTIVE')).rejects.toThrow()
      expect(workspace.events).toHaveLength(before)
    } finally {
      workspace.cleanup()
    }
  })
})

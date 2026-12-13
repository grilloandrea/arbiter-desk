import { describe, expect, it } from 'vitest'
import { runMigrations } from '../../src/main/db/migrate'
import { createTempWorkspace, tournamentSettings } from '../helpers/database'

describe('database v1 migration', () => {
  it('creates the complete schema and safety pragmas', async () => {
    const workspace = createTempWorkspace()

    try {
      const snapshot = await workspace.tournaments.create(
        tournamentSettings({ name: 'Migrazione' }),
        workspace.databasePath
      )
      const database = workspace.manager.requireConnection()

      expect(snapshot.tournament.status).toBe('SETUP')
      expect(database.pragma('foreign_keys', { simple: true })).toBe(1)
      expect(String(database.pragma('journal_mode', { simple: true })).toLowerCase()).toBe('wal')
      expect(database.pragma('synchronous', { simple: true })).toBe(2)
      expect(database.pragma('busy_timeout', { simple: true })).toBe(5000)
      expect(database.pragma('user_version', { simple: true })).toBe(1)

      const tables = (
        database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
          name: string
        }[]
      ).map((row) => row.name)

      expect(tables).toEqual(
        expect.arrayContaining([
          'schema_migrations',
          'tournaments',
          'teams',
          'players',
          'rounds',
          'matches',
          'games',
          'pairing_warnings',
          'audit_log'
        ])
      )

      const migrations = database
        .prepare('SELECT version, name FROM schema_migrations ORDER BY version')
        .all() as { version: number; name: string }[]
      expect(migrations).toEqual([{ version: 1, name: 'initial-tournament-schema' }])

      const audit = database
        .prepare('SELECT action, revision FROM audit_log ORDER BY revision')
        .all() as { action: string; revision: number }[]
      expect(audit).toEqual([{ action: 'TOURNAMENT_CREATED', revision: 1 }])

      const again = runMigrations(database)
      expect(again.applied).toEqual([])
      expect(again.toVersion).toBe(1)
    } finally {
      workspace.cleanup()
    }
  })

  it('enforces unique and foreign-key constraints inside transactions', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const database = workspace.manager.requireConnection()
      const tournament = workspace.session ? await workspace.session.getTournament() : null
      expect(tournament).not.toBeNull()

      const insertTeam = database.prepare(
        `INSERT INTO teams (id, tournament_id, tpn, name, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )

      insertTeam.run('t1', tournament?.id, 1, 'Team 1', new Date().toISOString())

      expect(() =>
        insertTeam.run('t2', tournament?.id, 1, 'Team 2', new Date().toISOString())
      ).toThrow()

      expect(() =>
        database
          .prepare(
            `INSERT INTO players (id, tournament_id, team_id, first_name, last_name, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            'p1',
            tournament?.id,
            'missing-team',
            'Mario',
            'Rossi',
            new Date().toISOString(),
            new Date().toISOString()
          )
      ).toThrow()
    } finally {
      workspace.cleanup()
    }
  })

  it('rolls back a failed mutation, revision and audit entry', async () => {
    const workspace = createTempWorkspace()

    try {
      const created = await workspace.tournaments.create(
        tournamentSettings(),
        workspace.databasePath
      )
      const beforeRevision = created.tournament.revision

      await expect(
        workspace.session.mutate('FAILED', 'TEAM', null, { test: true }, ({ database, tournamentId, now }) => {
          database
            .prepare(
              `INSERT INTO teams (id, tournament_id, tpn, name, created_at)
               VALUES (?, ?, ?, ?, ?)`
            )
            .run('rollback-team', tournamentId, 1, 'Rollback', now)
          throw new Error('forced rollback')
        })
      ).rejects.toThrow('forced rollback')

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.teams).toEqual([])
      expect(snapshot?.tournament.revision).toBe(beforeRevision)

      const audit = workspace.manager
        .requireConnection()
        .prepare('SELECT COUNT(*) AS count FROM audit_log')
        .get() as { count: number }
      expect(audit.count).toBe(1)
    } finally {
      workspace.cleanup()
    }
  })
})

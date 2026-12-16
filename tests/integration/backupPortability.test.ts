import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  backupsDirectory,
  listBackups,
  rotateBackups,
  verifyDatabaseCandidate
} from '../../src/main/services/backupService'
import { createTempWorkspace, playerDraft, tournamentSettings } from '../helpers/database'

describe('backup, restore and portability', () => {
  it('creates verified online backups, lists and restores them', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Backup Test' }),
        workspace.databasePath
      )
      await workspace.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      await workspace.players.create(playerDraft('Luca', 'Bianchi', { tpn: 2 }))

      const backup = await workspace.tournaments.createBackup({ reason: 'MANUAL' })
      const directory = backupsDirectory(workspace.databasePath)
      expect(existsSync(join(directory, backup.fileName))).toBe(true)
      expect(verifyDatabaseCandidate(join(directory, backup.fileName)).tournamentId).toBeDefined()

      const list = await workspace.tournaments.listBackups()
      expect(list).toHaveLength(1)
      expect(list[0]).toMatchObject({ fileName: backup.fileName, reason: 'MANUAL' })

      const roundBackup = await workspace.tournaments.prepareRoundGeneration(1)
      expect(roundBackup.reason).toBe('ROUND_GENERATION')
      const correctionBackup = await workspace.tournaments.prepareRetroactiveCorrection()
      expect(correctionBackup.reason).toBe('RETROACTIVE_CORRECTION')

      await workspace.players.update({
        ...playerDraft('Mario', 'Modificato', { tpn: 1 }),
        id: (await workspace.session.getSnapshot())?.players.find(
          (player) => player.firstName === 'Mario'
        )?.id as string
      })

      const restored = await workspace.tournaments.restoreBackup(backup.fileName)
      expect(restored.players.find((player) => player.tpn === 1)?.lastName).toBe('Rossi')
      expect(restored.tournament.revision).toBeGreaterThan(1)
    } finally {
      workspace.cleanup()
    }
  })

  it('rotates only app-generated backup files', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      await workspace.tournaments.createBackup({ reason: 'MANUAL' })
      await workspace.tournaments.createBackup({ reason: 'MASS_IMPORT' })

      const directory = backupsDirectory(workspace.databasePath)
      const unrelated = join(directory, 'documento-personale.db')
      writeFileSync(unrelated, 'do not delete', 'utf8')

      rotateBackups(workspace.databasePath, 1)
      const remaining = readdirSync(directory)

      expect(remaining).toContain('documento-personale.db')
      expect(remaining.filter((name) => /^arbiterdesk-.*\.db$/i.test(name))).toHaveLength(1)
      expect(listBackups(workspace.databasePath)).toHaveLength(1)
    } finally {
      workspace.cleanup()
    }
  })

  it('exports and imports a database without losing rows', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Portabile' }),
        workspace.databasePath
      )
      await workspace.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      await workspace.players.create(playerDraft('Luca', 'Bianchi', { tpn: 2 }))

      const exportPath = join(workspace.directory, 'export.db')
      await workspace.tournaments.exportDatabase(exportPath)
      expect(verifyDatabaseCandidate(exportPath).tournamentId).toBeDefined()
      expect(readdirSync(workspace.directory).filter((name) => name.startsWith('.arbiterdesk-export'))).toHaveLength(0)

      const importPath = join(workspace.directory, 'imported.db')
      const imported = await workspace.tournaments.importDatabase(exportPath, importPath)
      expect(imported.tournament.name).toBe('Portabile')
      expect(imported.players).toHaveLength(2)
      expect(imported.counts.players).toBe(2)
    } finally {
      workspace.cleanup()
    }
  })

  it('exports and imports JSON with settings, entities and _x2 values', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({
          name: 'JSON Test',
          mode: 'TEAM',
          boardsPerTeam: 2,
          scoringGame: '3-1-0'
        }),
        workspace.databasePath
      )
      const snapshot = await workspace.session.getSnapshot()
      await workspace.teams.create({ name: 'A', club: 'Club A', tpn: null, isWithdrawn: false, pausedRounds: [] })
      await workspace.teams.create({ name: 'B', club: null, tpn: null, isWithdrawn: false, pausedRounds: [] })
      const teams = (await workspace.session.getSnapshot())?.teams ?? []
      await workspace.players.create(
        playerDraft('Mario', 'Rossi', {
          teamId: teams[0].id,
          eloFide: 2000
        })
      )
      await workspace.players.create(
        playerDraft('Luca', 'Bianchi', {
          teamId: teams[0].id,
          eloFide: 1800
        })
      )

      const jsonPath = join(workspace.directory, 'torneo.json')
      await workspace.tournaments.exportJson(jsonPath)

      const destination = join(workspace.directory, 'json-import.db')
      const imported = await workspace.tournaments.importJson(jsonPath, destination)

      expect(imported.tournament.name).toBe('JSON Test')
      expect(imported.tournament.scoringGame).toBe('3-1-0')
      expect(imported.teams).toHaveLength(2)
      expect(imported.players).toHaveLength(2)
      expect(imported.players[0].eloFide).toBe(2000)
      expect(imported.tournament.revision).toBeGreaterThan(snapshot?.tournament.revision ?? 0)
    } finally {
      workspace.cleanup()
    }
  })

  it('rejects a backup belonging to a different tournament', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Primo' }),
        workspace.databasePath
      )
      const firstBackup = await workspace.tournaments.createBackup({ reason: 'MANUAL' })
      await workspace.tournaments.close()

      const secondPath = join(workspace.directory, 'secondo.db')
      await workspace.tournaments.create(tournamentSettings({ name: 'Secondo' }), secondPath)
      const secondBackup = await workspace.tournaments.createBackup({ reason: 'MANUAL' })

      await workspace.tournaments.close()
      const recent = workspace.preferences.get().recentTournaments.find(
        (entry) => entry.name === 'Primo'
      )
      await workspace.tournaments.openRecent(recent?.id as string)

      await expect(
        workspace.tournaments.restoreBackup(secondBackup.fileName)
      ).rejects.toMatchObject({ code: 'BACKUP_TOURNAMENT_MISMATCH' })

      expect(firstBackup.fileName).not.toBe(secondBackup.fileName)
    } finally {
      workspace.cleanup()
    }
  })

  it('deletes only the selected backup and its sidecars, keeping the active database intact', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Eliminazione copie' }),
        workspace.databasePath
      )
      await workspace.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      const selected = await workspace.tournaments.createBackup({ reason: 'MANUAL' })
      const kept = await workspace.tournaments.createBackup({ reason: 'MASS_IMPORT' })
      const directory = backupsDirectory(workspace.databasePath)
      const selectedPath = join(directory, selected.fileName)
      const keptPath = join(directory, kept.fileName)
      writeFileSync(`${selectedPath}-wal`, 'selected wal', 'utf8')
      writeFileSync(`${selectedPath}-shm`, 'selected shm', 'utf8')
      writeFileSync(`${keptPath}-wal`, 'kept wal', 'utf8')
      const eventsBefore = workspace.events.length

      const result = await workspace.tournaments.deleteBackup(selected.fileName)

      expect(result).toEqual({ fileName: selected.fileName, deleted: true })
      expect(existsSync(selectedPath)).toBe(false)
      expect(existsSync(`${selectedPath}-wal`)).toBe(false)
      expect(existsSync(`${selectedPath}-shm`)).toBe(false)
      expect(existsSync(keptPath)).toBe(true)
      expect(existsSync(`${keptPath}-wal`)).toBe(true)
      expect(existsSync(workspace.databasePath)).toBe(true)
      expect((await workspace.tournaments.listBackups()).map((backup) => backup.fileName)).toEqual([
        kept.fileName
      ])
      expect(workspace.events.slice(eventsBefore)).toMatchObject([
        { scope: 'BACKUP', reason: 'BACKUP_DELETED' }
      ])

      const recentId = workspace.preferences
        .get()
        .recentTournaments.find((recent) => recent.name === 'Eliminazione copie')?.id as string
      await workspace.tournaments.close()
      const reopened = await workspace.tournaments.openRecent(recentId)
      expect(reopened.players).toHaveLength(1)
      expect(reopened.players[0]).toMatchObject({ firstName: 'Mario', lastName: 'Rossi' })
      expect(verifyDatabaseCandidate(workspace.databasePath).tournamentId).toBe(
        reopened.tournament.id
      )
    } finally {
      workspace.cleanup()
    }
  })

  it('rejects traversal, foreign names and missing backups without side effects', async () => {
    const workspace = createTempWorkspace()

    try {
      await expect(
        workspace.tournaments.deleteBackup('arbiterdesk-mancante.db')
      ).rejects.toMatchObject({ code: 'NO_TOURNAMENT' })

      await workspace.tournaments.create(
        tournamentSettings({ name: 'Protezione copie' }),
        workspace.databasePath
      )
      const backup = await workspace.tournaments.createBackup({ reason: 'MANUAL' })
      const directory = backupsDirectory(workspace.databasePath)
      const unrelated = join(directory, 'documento-personale.db')
      const nonDatabase = join(directory, 'arbiterdesk-nota.txt')
      writeFileSync(unrelated, 'do not delete', 'utf8')
      writeFileSync(nonDatabase, 'do not delete', 'utf8')
      const before = readdirSync(directory).sort()
      const eventsBefore = workspace.events.length

      for (const name of ['../torneo.db', '..\\torneo.db', 'documento-personale.db']) {
        await expect(workspace.tournaments.deleteBackup(name)).rejects.toMatchObject({
          code: 'INVALID_BACKUP_NAME'
        })
      }

      await expect(
        workspace.tournaments.deleteBackup('arbiterdesk-nota.txt')
      ).rejects.toMatchObject({ code: 'INVALID_BACKUP_NAME' })
      await expect(
        workspace.tournaments.deleteBackup('arbiterdesk-mancante.db')
      ).rejects.toMatchObject({ code: 'BACKUP_NOT_FOUND' })

      expect(existsSync(unrelated)).toBe(true)
      expect(existsSync(nonDatabase)).toBe(true)
      expect(existsSync(workspace.databasePath)).toBe(true)
      expect(existsSync(join(directory, backup.fileName))).toBe(true)
      expect(readdirSync(directory).sort()).toEqual(before)
      expect(workspace.events).toHaveLength(eventsBefore)
    } finally {
      workspace.cleanup()
    }
  })

  it('imports a live WAL-backed database through the online backup API', async () => {
    const source = createTempWorkspace()
    const target = createTempWorkspace()

    try {
      await source.tournaments.create(
        tournamentSettings({ name: 'WAL Source' }),
        source.databasePath
      )
      await source.players.create(playerDraft('Mario', 'Rossi', { tpn: 1 }))
      await source.players.create(playerDraft('Luca', 'Bianchi', { tpn: 2 }))
      // Keep the source connection open so committed pages may still be in WAL.

      const destination = join(target.directory, 'wal-import.db')
      const imported = await target.tournaments.importDatabase(
        source.databasePath,
        destination
      )

      expect(imported.tournament.name).toBe('WAL Source')
      expect(imported.players).toHaveLength(2)
      expect(imported.players.map((player) => player.tpn)).toEqual([1, 2])
    } finally {
      source.cleanup()
      target.cleanup()
    }
  })

  it('rejects a malformed JSON document before creating a database', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const source = join(workspace.directory, 'bad.json')
      writeFileSync(
        source,
        JSON.stringify({ format: 'arbiterdesk-tournament', schemaVersion: 99, tables: {} }),
        'utf8'
      )

      const destination = join(workspace.directory, 'bad-import.db')
      await expect(
        workspace.tournaments.importJson(source, destination)
      ).rejects.toThrow(/schema version/i)
      expect(existsSync(destination)).toBe(false)

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.tournament.name).toBe('Torneo Test')
    } finally {
      workspace.cleanup()
    }
  })
})

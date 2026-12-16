import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createTempWorkspace, tournamentSettings } from '../helpers/database'

describe('recent tournament removal', () => {
  it('removes only the selected recent entry and leaves files and directories intact', async () => {
    const workspace = createTempWorkspace()

    try {
      const firstPath = join(workspace.directory, 'primo.db')
      const secondPath = join(workspace.directory, 'secondo.db')

      await workspace.tournaments.create(
        tournamentSettings({ name: 'Primo' }),
        firstPath
      )
      const firstRecent = workspace.preferences.get().recentTournaments[0]
      await workspace.tournaments.close()

      await workspace.tournaments.create(
        tournamentSettings({ name: 'Secondo' }),
        secondPath
      )
      const secondRecent = workspace.preferences.get().recentTournaments[0]
      workspace.preferences.setLastDirectory('open', workspace.directory)
      workspace.preferences.setLastDirectory('export', join(workspace.directory, 'export'))
      workspace.preferences.setLastDirectory('import', join(workspace.directory, 'import'))

      expect(workspace.preferences.removeRecent(firstRecent.id)).toEqual({ removed: true })

      const preferences = workspace.preferences.get()
      expect(preferences.recentTournaments.map((recent) => recent.id)).toEqual([
        secondRecent.id
      ])
      expect(preferences.lastOpenDirectory).toBe(workspace.directory)
      expect(preferences.lastExportDirectory).toBe(join(workspace.directory, 'export'))
      expect(preferences.lastImportDirectory).toBe(join(workspace.directory, 'import'))
      expect(existsSync(firstPath)).toBe(true)
      expect(statSync(firstPath).size).toBeGreaterThan(0)
      expect(existsSync(secondPath)).toBe(true)
      expect(
        readdirSync(workspace.dataDirectory).filter((name) =>
          name.startsWith('.preferences-')
        )
      ).toHaveLength(0)
    } finally {
      workspace.cleanup()
    }
  })

  it('returns a no-op result for an unknown id without rewriting preferences', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ name: 'Presente' }),
        workspace.databasePath
      )
      const preferencesPath = join(workspace.dataDirectory, 'preferences.json')
      const before = readFileSync(preferencesPath, 'utf8')

      expect(workspace.preferences.removeRecent('recent-id-inesistente')).toEqual({
        removed: false
      })
      expect(readFileSync(preferencesPath, 'utf8')).toBe(before)
      expect(workspace.preferences.get().recentTournaments).toHaveLength(1)
    } finally {
      workspace.cleanup()
    }
  })

  it('removes a recent entry even when its tournament file is missing', async () => {
    const workspace = createTempWorkspace()

    try {
      const filePath = join(workspace.directory, 'scomparso.db')
      await workspace.tournaments.create(tournamentSettings({ name: 'Scomparso' }), filePath)
      const recentId = workspace.preferences.get().recentTournaments[0].id
      await workspace.tournaments.close()
      rmSync(filePath, { force: true })

      const before = workspace.preferences.get().recentTournaments[0]
      expect(before.id).toBe(recentId)
      expect(before.missing).toBe(true)

      expect(workspace.preferences.removeRecent(recentId)).toEqual({ removed: true })
      expect(workspace.preferences.get().recentTournaments).toHaveLength(0)
      expect(existsSync(filePath)).toBe(false)
    } finally {
      workspace.cleanup()
    }
  })
})

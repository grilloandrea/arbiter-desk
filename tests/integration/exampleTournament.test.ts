import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openTournamentDatabase } from '../../src/main/db/connection'
import { importPortableJson } from '../../src/main/services/portabilityService'

describe('examples/demo-tournament.json', () => {
  it('is a fictional, importable portable tournament', () => {
    const directory = mkdtempSync(join(tmpdir(), 'arbiterdesk-example-'))
    const source = resolve(process.cwd(), 'examples', 'demo-tournament.json')
    const destination = join(directory, 'demo.db')

    try {
      const rawText = readFileSync(source, 'utf8')
      expect(rawText).not.toMatch(/@|https?:\/\//i)
      const raw = JSON.parse(rawText) as {
        format: string
        schemaVersion: number
        rulesets: { pairing: string; tiebreak: string }
        tables: { players: { first_name: string; last_name: string }[] }
      }
      expect(raw.format).toBe('arbiterdesk-tournament')
      expect(raw.schemaVersion).toBe(1)
      expect(raw.rulesets).toEqual({
        pairing: 'CUSTOM_WEIGHTED_SWISS_V1',
        tiebreak: 'SIMPLIFIED_C07_V1'
      })
      expect(raw.tables.players).toHaveLength(8)
      expect(raw.tables.players.every((player) => player.first_name === 'Giocatore')).toBe(true)

      const imported = importPortableJson(source, destination)
      expect(imported.tournamentId).toBeTruthy()
      expect(existsSync(destination)).toBe(true)

      const database = openTournamentDatabase(destination)
      try {
        const tournament = database
          .prepare('SELECT name, status, mode, pairing_system FROM tournaments')
          .get() as { name: string; status: string; mode: string; pairing_system: string }
        expect(tournament.name).toBe('Torneo Dimostrativo Città di Esempio')
        expect(tournament.status).toBe('ACTIVE')
        expect(tournament.mode).toBe('INDIVIDUAL')
        expect(tournament.pairing_system).toBe('SWISS')
        expect(
          (database.prepare('SELECT COUNT(*) AS count FROM players').get() as { count: number })
            .count
        ).toBe(8)
        expect(
          (database.prepare('SELECT COUNT(*) AS count FROM rounds').get() as { count: number })
            .count
        ).toBe(2)
        expect(
          (
            database
              .prepare('SELECT COUNT(*) AS count FROM games WHERE result = ?')
              .get('PENDING') as { count: number }
          ).count
        ).toBe(0)
      } finally {
        database.close()
      }
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})

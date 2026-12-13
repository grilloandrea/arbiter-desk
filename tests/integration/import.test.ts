import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { createTempWorkspace, tournamentSettings } from '../helpers/database'

function writeCsv(path: string, rows: readonly (readonly string[])[]): void {
  const content = rows
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\r\n')
  writeFileSync(path, content, 'utf8')
}

describe('CSV/XLSX import', () => {
  it('imports Italian headers into a team tournament and creates rosters', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ mode: 'TEAM', boardsPerTeam: 2 }),
        workspace.databasePath
      )

      const file = join(workspace.directory, 'iscritti.csv')
      writeCsv(file, [
        ['nome', 'cognome', 'squadra', 'elo fide', 'titolo', 'sesso', 'anno', 'federazione', 'fide id'],
        ['Mario', 'Rossi', 'Squadra A', '2000', 'FM', 'M', '1990', 'ITA', '1001'],
        ['Luca', 'Bianchi', 'Squadra A', '1800', 'NC', 'M', '1991', 'ITA', '1002'],
        ['Anna', 'Verdi', 'Squadra B', '2100', 'NC', 'F', '1995', 'ITA', '1003']
      ])

      const analysis = await workspace.imports.analyze(file)
      expect(analysis.suggestedMapping.firstName).toBe(0)
      expect(analysis.suggestedMapping.lastName).toBe(1)
      expect(analysis.suggestedMapping.teamName).toBe(2)

      const report = await workspace.imports.commit({
        token: analysis.token,
        mapping: analysis.suggestedMapping,
        strategy: 'SKIP'
      })

      expect(report).toMatchObject({
        imported: 3,
        updated: 0,
        skipped: 0,
        teamsCreated: 2,
        errors: []
      })

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.teams).toHaveLength(2)
      expect(snapshot?.players).toHaveLength(3)
      expect(snapshot?.players.map((player) => player.titleCategory)).toEqual(
        expect.arrayContaining(['FM', 'NC'])
      )

      const teamA = snapshot?.teams.find((team) => team.name === 'Squadra A')
      const rosterA = snapshot?.players
        .filter((player) => player.teamId === teamA?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      expect(rosterA?.map((player) => player.lastName)).toEqual(['Rossi', 'Bianchi'])
      expect(teamA).toMatchObject({ averageEloSum: 3800, averageEloCount: 2 })
    } finally {
      workspace.cleanup()
    }
  })

  it('imports English headers into an individual tournament', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)

      const file = join(workspace.directory, 'players.csv')
      writeCsv(file, [
        ['first name', 'last name', 'rating fide', 'rating fsi', 'title', 'gender', 'birth year', 'federation', 'fide id'],
        ['Mario', 'Rossi', '2000', '1900', 'IM', 'M', '1985', 'ITA', '2001'],
        ['Luca', 'Bianchi', '1800', '1750', 'NC', 'M', '1990', 'ITA', '2002']
      ])

      const analysis = await workspace.imports.analyze(file)
      expect(analysis.suggestedMapping.eloFide).toBe(2)
      expect(analysis.suggestedMapping.eloFsi).toBe(3)

      const report = await workspace.imports.commit({
        token: analysis.token,
        mapping: analysis.suggestedMapping,
        strategy: 'SKIP'
      })

      expect(report.imported).toBe(2)
      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players.map((player) => player.tpn)).toEqual([1, 2])
      expect(snapshot?.players[0]).toMatchObject({
        firstName: 'Mario',
        lastName: 'Rossi',
        eloFide: 2000,
        eloFsi: 1900,
        titleCategory: 'IM'
      })
    } finally {
      workspace.cleanup()
    }
  })

  it('imports XLSX values without executing formulas', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const file = join(workspace.directory, 'players.xlsx')
      const workbook = XLSX.utils.book_new()
      const sheet = XLSX.utils.aoa_to_sheet([
        ['Nome', 'Cognome', 'Elo FIDE', 'Titolo'],
        ['Mario', 'Rossi', 2000, 'FM'],
        ['Luca', 'Bianchi', 1800, 'NC']
      ])
      XLSX.utils.book_append_sheet(workbook, sheet, 'Iscritti')
      XLSX.writeFile(workbook, file)

      const analysis = await workspace.imports.analyze(file)
      expect(analysis.fileType).toBe('XLSX')
      expect(analysis.sheetName).toBe('Iscritti')
      expect(analysis.suggestedMapping.firstName).toBe(0)

      const report = await workspace.imports.commit({
        token: analysis.token,
        mapping: analysis.suggestedMapping,
        strategy: 'SKIP'
      })
      expect(report.imported).toBe(2)
    } finally {
      workspace.cleanup()
    }
  })

  it('reports invalid rows and commits only valid rows', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const file = join(workspace.directory, 'invalid.csv')
      writeCsv(file, [
        ['nome', 'cognome', 'elo fide'],
        ['Mario', 'Rossi', '2000'],
        ['Senza', '', '1800'],
        ['Luca', 'Bianchi', 'non-un-numero']
      ])

      const analysis = await workspace.imports.analyze(file)
      const report = await workspace.imports.commit({
        token: analysis.token,
        mapping: analysis.suggestedMapping,
        strategy: 'SKIP'
      })

      expect(report.imported).toBe(1)
      expect(report.errors).toHaveLength(2)
      expect(report.errors.map((error) => error.rowNumber)).toEqual([3, 4])

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players).toHaveLength(1)
      expect(snapshot?.players[0].lastName).toBe('Rossi')
    } finally {
      workspace.cleanup()
    }
  })

  it('applies SKIP, UPDATE and CREATE duplicate strategies explicitly', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      const file = join(workspace.directory, 'duplicates.csv')
      writeCsv(file, [
        ['nome', 'cognome', 'elo fide', 'fide id'],
        ['Mario', 'Rossi', '2000', '3001'],
        ['Luca', 'Bianchi', '1800', '3002']
      ])

      const first = await workspace.imports.analyze(file)
      await workspace.imports.commit({
        token: first.token,
        mapping: first.suggestedMapping,
        strategy: 'CREATE'
      })

      const skipAnalysis = await workspace.imports.analyze(file)
      const skipped = await workspace.imports.commit({
        token: skipAnalysis.token,
        mapping: skipAnalysis.suggestedMapping,
        strategy: 'SKIP'
      })
      expect(skipped).toMatchObject({ imported: 0, updated: 0, skipped: 2 })

      writeCsv(file, [
        ['nome', 'cognome', 'elo fide', 'fide id'],
        ['Mario', 'Rossi', '2100', '3001'],
        ['Luca', 'Bianchi', '1850', '3002']
      ])
      const updateAnalysis = await workspace.imports.analyze(file)
      const updated = await workspace.imports.commit({
        token: updateAnalysis.token,
        mapping: updateAnalysis.suggestedMapping,
        strategy: 'UPDATE'
      })
      expect(updated).toMatchObject({ imported: 0, updated: 2, skipped: 0 })

      const createAnalysis = await workspace.imports.analyze(file)
      const created = await workspace.imports.commit({
        token: createAnalysis.token,
        mapping: createAnalysis.suggestedMapping,
        strategy: 'CREATE'
      })
      expect(created.imported).toBe(2)

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players).toHaveLength(4)
      expect(snapshot?.players.some((player) => player.eloFide === 2100)).toBe(true)
    } finally {
      workspace.cleanup()
    }
  })

  it('does not mutate the database when every row is invalid', async () => {
    const workspace = createTempWorkspace()

    try {
      const created = await workspace.tournaments.create(
        tournamentSettings(),
        workspace.databasePath
      )
      const file = join(workspace.directory, 'all-invalid.csv')
      writeCsv(file, [
        ['nome', 'cognome'],
        ['', 'Rossi'],
        ['Mario', '']
      ])

      const analysis = await workspace.imports.analyze(file)
      const report = await workspace.imports.commit({
        token: analysis.token,
        mapping: analysis.suggestedMapping,
        strategy: 'SKIP'
      })

      expect(report).toMatchObject({
        imported: 0,
        updated: 0,
        skipped: 0,
        teamsCreated: 0,
        revision: created.tournament.revision
      })
      expect(report.errors).toHaveLength(2)

      const snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players).toHaveLength(0)
      expect(snapshot?.tournament.revision).toBe(created.tournament.revision)
      expect(await workspace.tournaments.listBackups()).toHaveLength(0)
    } finally {
      workspace.cleanup()
    }
  })
})

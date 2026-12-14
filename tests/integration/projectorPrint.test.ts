import { describe, expect, it, vi } from 'vitest'
import type { TournamentSettingsInput } from '../../src/shared/domain'
import {
  createTempWorkspace,
  playerDraft,
  teamDraft,
  tournamentSettings,
  type TempWorkspace
} from '../helpers/database'

vi.mock('electron', () => ({
  app: { isPackaged: true },
  BrowserWindow: class {}
}))

import { PrintService } from '../../src/main/services/printService'

async function individualWorkspace(
  players: readonly { firstName: string; lastName: string; overrides?: Record<string, unknown> }[],
  overrides: Partial<TournamentSettingsInput> = {}
): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings(overrides),
    workspace.databasePath
  )

  for (let index = 0; index < players.length; index += 1) {
    const entry = players[index]
    await workspace.players.create(
      playerDraft(entry.firstName, entry.lastName, {
        tpn: index + 1,
        eloFide: 2000 - index * 20,
        ...entry.overrides
      })
    )
  }

  await workspace.tournaments.setStatus('ACTIVE')
  return workspace
}

async function finishRound(
  workspace: TempWorkspace,
  roundNumber: number,
  results: readonly string[]
): Promise<void> {
  await workspace.rounds.publish(roundNumber)
  const state = await workspace.rounds.getState({ roundNumber })

  for (let index = 0; index < (state.detail?.matches.length ?? 0); index += 1) {
    const match = state.detail?.matches[index]

    if (match !== undefined && match.byeType === 'NONE') {
      await workspace.rounds.enterResult({
        roundNumber,
        tableNumber: match.tableNumber,
        result: results[index] as never
      })
    }
  }

  await workspace.rounds.complete(roundNumber)
}

async function createPlayers(
  workspace: TempWorkspace,
  count: number
): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await workspace.players.create(
      playerDraft(`P${index + 1}`, `Cognome Molto Lungo ${index + 1}`, {
        tpn: index + 1,
        eloFide: 2000 - index * 10,
        gender: index % 2 === 0 ? 'F' : 'M',
        birthYear: index === 0 ? 2012 : index === 1 ? 1960 : 1990
      })
    )
  }
}

describe('projector read model', () => {
  it('reflects committed results, selection and filters without changing the official ranking', async () => {
    const workspace = await individualWorkspace([
      {
        firstName: 'Alessandra',
        lastName: 'Della Valle',
        overrides: { gender: 'F', birthYear: 2012, eloFide: 1900 }
      },
      {
        firstName: 'Bruno',
        lastName: 'Bianchi',
        overrides: { gender: 'M', birthYear: 2008, eloFide: 2100 }
      },
      {
        firstName: 'Carla',
        lastName: 'Verdi',
        overrides: { gender: 'F', birthYear: 1960, eloFide: 1600, eloFsi: 1650 }
      },
      {
        firstName: 'Dario',
        lastName: 'Neri',
        overrides: { gender: 'M', birthYear: 2010, eloFide: 1450 }
      }
    ])

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      const draft = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'ALL' }
      })
      expect(draft.tournament?.name).toBe('Torneo Test')
      expect(draft.rounds).toHaveLength(1)
      expect(draft.pairings?.roundNumber).toBe(1)
      expect(draft.pairings?.status).toBe('DRAFT')
      expect(draft.pairings?.matches).toHaveLength(2)
      expect(draft.standings?.throughRound).toBeNull()
      expect(draft.standings?.rows.every((row) => row.scoreX2 === 0)).toBe(true)

      await workspace.rounds.publish(1)
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 1,
        result: '1-0'
      })
      const afterFirst = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'ALL' }
      })
      expect(afterFirst.pairings?.status).toBe('PUBLISHED')
      expect(afterFirst.standings?.throughRound).toBe(1)
      expect(afterFirst.standings?.rows).toHaveLength(4)
      expect(afterFirst.standings?.rows[0]?.scoreX2).toBe(2)
      const revision = afterFirst.revision

      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 2,
        result: '1-0'
      })
      const afterSecond = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'ALL' }
      })
      expect(afterSecond.revision).toBeGreaterThan(revision)
      expect(afterSecond.standings?.rows.filter((row) => row.scoreX2 === 2)).toHaveLength(2)

      const fullStandings = afterSecond.standings
      expect(fullStandings).not.toBeNull()
      const female = await workspace.rounds.getProjectorReadModel(
        { roundNumber: 1, filter: { kind: 'FEMALE' } },
        ['STANDINGS']
      )
      expect(female.tournament).toBeUndefined()
      expect(female.rounds).toBeUndefined()
      expect(female.pairings).toBeUndefined()
      expect(female.standings?.filterLabel).toBe('Femminile')
      expect(female.standings?.totalParticipants).toBe(4)
      expect(female.standings?.rows).toHaveLength(2)
      expect(female.standings?.rows.map((row) => row.filterPosition)).toEqual([1, 2])

      for (const row of female.standings?.rows ?? []) {
        const official = fullStandings?.rows.find((entry) => entry.entityId === row.entityId)
        expect(row.rank).toBe(official?.rank)
        expect(row.position).toBe(official?.position)
        expect(row.scoreX2).toBe(official?.scoreX2)
      }

      const under = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'UNDER', ageLimit: 18 }
      })
      expect(under.standings?.rows).toHaveLength(3)
      const over = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'OVER', ageLimit: 50 }
      })
      expect(over.standings?.rows).toHaveLength(1)
      expect(over.standings?.rows[0]?.displayName).toBe('Verdi Carla')

      const teamOver = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'OVER', ageLimit: 50 }
      })
      expect(teamOver.standings?.rows[0]?.filterPosition).toBe(1)

      const onlyTournament = await workspace.rounds.getProjectorReadModel(
        { roundNumber: 1, filter: { kind: 'ALL' } },
        ['TOURNAMENT']
      )
      expect(onlyTournament.tournament?.name).toBe('Torneo Test')
      expect(onlyTournament.rounds?.length).toBe(1)
      expect(onlyTournament.pairings).toBeUndefined()
      expect(onlyTournament.standings).toBeUndefined()
    } finally {
      workspace.cleanup()
    }
  })

  it('selects historical rounds and filters standings through the selected round', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      await createPlayers(workspace, 4)
      await workspace.tournaments.setStatus('ACTIVE')
      await workspace.rounds.generate({ roundNumber: 1 })
      await finishRound(workspace, 1, ['1-0', '1-0'])
      await workspace.rounds.generate({ roundNumber: 2 })
      await workspace.rounds.publish(2)
      const round2 = await workspace.rounds.getState({ roundNumber: 2 })

      for (const match of round2.detail?.matches ?? []) {
        if (match.byeType === 'NONE') {
          await workspace.rounds.enterResult({
            roundNumber: 2,
            tableNumber: match.tableNumber,
            result: '1-0'
          })
        }
      }

      const throughTwo = await workspace.rounds.getProjectorReadModel({
        roundNumber: 2,
        filter: { kind: 'ALL' }
      })
      const throughOne = await workspace.rounds.getProjectorReadModel({
        roundNumber: 1,
        filter: { kind: 'ALL' }
      })
      expect(throughTwo.standings?.throughRound).toBe(2)
      expect(throughOne.standings?.throughRound).toBe(1)
      expect(throughOne.pairings?.roundNumber).toBe(1)
      expect(throughTwo.pairings?.roundNumber).toBe(2)

      const totalTwo = (throughTwo.standings?.rows ?? []).reduce(
        (sum, row) => sum + row.scoreX2,
        0
      )
      const totalOne = (throughOne.standings?.rows ?? []).reduce(
        (sum, row) => sum + row.scoreX2,
        0
      )
      expect(totalOne).toBe(4)
      expect(totalTwo).toBe(8)
    } finally {
      workspace.cleanup()
    }
  })
})

function sourceShape(pairings: { matches: readonly { tableNumber: number }[] }): void {
  expect(pairings.matches.length).toBeGreaterThan(0)
}

describe('print service documents', () => {
  it('builds every individual document kind and keeps an immutable snapshot during edits', async () => {
    const workspace = await individualWorkspace([
      {
        firstName: 'Alessandra',
        lastName: 'Della Valle Lunghissima',
        overrides: { gender: 'F', birthYear: 2012, eloFide: 1900 }
      },
      {
        firstName: 'Bruno',
        lastName: 'Bianchi',
        overrides: { gender: 'M', birthYear: 2008, eloFide: 2100 }
      },
      {
        firstName: 'Carla',
        lastName: 'Verdi',
        overrides: { gender: 'F', birthYear: 1960, eloFide: 0, eloFsi: 1600 }
      },
      {
        firstName: 'Dario',
        lastName: 'Neri',
        overrides: { gender: 'M', birthYear: 2010, eloFide: 1450 }
      }
    ])

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 1,
        result: '1-0'
      })
      const printer = new PrintService(workspace.session)
      const roster = await printer.buildDocument({
        kind: 'ROSTER',
        filter: { kind: 'FEMALE' }
      })
      expect(roster.kind).toBe('ROSTER')
      if (roster.kind === 'ROSTER') {
        expect(roster.pages.flatMap((page) => page.rows)).toHaveLength(2)
      }

      const pairings = await printer.buildDocument({ kind: 'PAIRINGS', roundNumber: 1 })
      expect(pairings.kind).toBe('PAIRINGS')
      if (pairings.kind === 'PAIRINGS') {
        sourceShape(pairings.pages[0] ?? { matches: [] })
        expect(pairings.pages[0]?.matches).toHaveLength(2)
        expect(pairings.pages[0]?.matches[0]?.result).toBe('1-0')
      }

      const sheets = await printer.buildDocument({
        kind: 'SCORESHEETS',
        roundNumber: 1
      })
      expect(sheets.kind).toBe('SCORESHEETS')
      if (sheets.kind === 'SCORESHEETS') {
        expect(sheets.pages[0]?.cards).toHaveLength(2)
        expect(JSON.stringify(sheets)).not.toContain('1-0')
      }

      const standings = await printer.buildDocument({ kind: 'STANDINGS' })
      expect(standings.kind).toBe('STANDINGS')
      if (standings.kind === 'STANDINGS') {
        expect(standings.pages[0]?.rows[0]?.scoreX2).toBe(2)
      }
      const before = JSON.stringify(standings)

      const filteredStandings = await printer.buildDocument({
        kind: 'STANDINGS',
        filter: { kind: 'UNDER', ageLimit: 18 }
      })
      if (filteredStandings.kind === 'STANDINGS') {
        expect(filteredStandings.pages.flatMap((page) => page.rows)).toHaveLength(3)
        expect(
          filteredStandings.pages
            .flatMap((page) => page.rows)
            .every((row) => row.filterPosition !== null)
        ).toBe(true)
      }

      const cross = await printer.buildDocument({ kind: 'CROSSTABLE' })
      expect(cross.kind).toBe('CROSSTABLE')
      if (cross.kind === 'CROSSTABLE') {
        expect(cross.landscape).toBe(true)
        expect(cross.participants).toHaveLength(4)
      }

      // Build-time snapshot is immutable even if the tournament changes.
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 1,
        result: '0-1'
      })
      expect(JSON.stringify(standings)).toBe(before)
      const changed = await printer.buildDocument({ kind: 'STANDINGS' })
      expect(JSON.stringify(changed)).not.toBe(before)

      await expect(
        printer.buildDocument({ kind: 'PAIRINGS', roundNumber: 42 })
      ).rejects.toMatchObject({ code: 'ROUND_NOT_FOUND' })
    } finally {
      workspace.cleanup()
    }
  })

  it('builds team documents with 20 boards per match', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({
          mode: 'TEAM',
          boardsPerTeam: 20,
          totalRounds: 1
        }),
        workspace.databasePath
      )

      for (let teamIndex = 1; teamIndex <= 2; teamIndex += 1) {
        await workspace.teams.create(
          teamDraft(`Squadra ${teamIndex}`, {
            club: `Club ${teamIndex}`
          })
        )
        const snapshot = await workspace.session.getSnapshot()
        const team = snapshot?.teams.find((entry) => entry.tpn === teamIndex)

        for (let playerIndex = 1; playerIndex <= 20; playerIndex += 1) {
          await workspace.players.create(
            playerDraft(`Giocatore ${teamIndex}-${playerIndex}`, 'Cognome Lungo', {
              teamId: team?.id,
              rosterOrder: playerIndex,
              eloFide: 2200 - teamIndex * 30 - playerIndex,
              gender: playerIndex === 1 ? 'F' : 'M',
              birthYear: playerIndex === 2 ? 1960 : 2009
            })
          )
        }
      }

      await workspace.tournaments.setStatus('ACTIVE')
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      const printer = new PrintService(workspace.session)

      const pairings = await printer.buildDocument({ kind: 'PAIRINGS', roundNumber: 1 })
      expect(pairings.meta.mode).toBe('TEAM')
      if (pairings.kind === 'PAIRINGS') {
        expect(pairings.pages[0]?.matches[0]?.games).toHaveLength(20)
      }

      const sheets = await printer.buildDocument({
        kind: 'SCORESHEETS',
        roundNumber: 1
      })
      if (sheets.kind === 'SCORESHEETS') {
        expect(sheets.pages[0]?.cards[0]?.boards).toHaveLength(20)
        expect(sheets.pages[0]?.cards[0]?.isTeam).toBe(true)
      }

      const roster = await printer.buildDocument({ kind: 'ROSTER' })
      if (roster.kind === 'ROSTER') {
        expect(roster.pages.flatMap((page) => page.rows)).toHaveLength(40)
        const female = await printer.buildDocument({
          kind: 'ROSTER',
          filter: { kind: 'FEMALE' }
        })
        if (female.kind === 'ROSTER') {
          expect(female.pages.flatMap((page) => page.rows)).toHaveLength(2)
        }
      }

      const standings = await printer.buildDocument({
        kind: 'STANDINGS',
        filter: { kind: 'ELO_BAND', eloMin: 2000 }
      })
      if (standings.kind === 'STANDINGS') {
        expect(standings.pages.flatMap((page) => page.rows)).toHaveLength(2)
      }

      const cross = await printer.buildDocument({ kind: 'CROSSTABLE' })
      if (cross.kind === 'CROSSTABLE') {
        expect(cross.participants).toHaveLength(2)
        expect(cross.landscape).toBe(true)
        expect(cross.pages[0]?.rows[0]?.cells.some((cell) => cell !== null)).toBe(true)
      }
    } finally {
      workspace.cleanup()
    }
  })
})

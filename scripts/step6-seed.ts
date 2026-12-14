import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseManager } from '../src/main/db/connection'
import { InProcessPairingRunner } from '../src/main/services/pairingRunner'
import { PlayerService } from '../src/main/services/playerService'
import { PreferencesService } from '../src/main/services/preferencesService'
import { RoundService } from '../src/main/services/roundService'
import { TournamentService } from '../src/main/services/tournamentService'
import { TournamentSession } from '../src/main/services/tournamentSession'
import type { TournamentUpdatedEvent } from '../src/shared/domain'

async function main(): Promise<void> {
  const userData = process.argv[2]
  const databasePath = process.argv[3]

  if (userData === undefined || databasePath === undefined) {
    throw new Error('Usage: step6-seed <userDataDir> <databasePath>')
  }

  const manager = new DatabaseManager()
  const session = new TournamentSession(manager)
  const preferences = new PreferencesService(userData)
  const events: TournamentUpdatedEvent[] = []
  const broadcast = (event: TournamentUpdatedEvent): void => {
    events.push(event)
  }
  const tournaments = new TournamentService(session, preferences, broadcast, '0.1.0')
  const players = new PlayerService(session, broadcast)
  const rounds = new RoundService(session, broadcast, new InProcessPairingRunner())

  try {
    const snapshot = await tournaments.create(
      {
        name: 'Finale Runtime Demo — Nomi Molto Lunghi',
        mode: 'INDIVIDUAL',
        pairingSystem: 'SWISS',
        roundRobinCycles: 1,
        totalRounds: 3,
        boardsPerTeam: 4,
        enforceBoardOrder: true,
        scoringGame: '1-0.5-0',
        scoringMatch: '2-1-0',
        initialRankingRule: 'FIDE_FSI',
        initialSeed: null,
        initialColor: 'W',
        tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
        byePointsMode: 0,
        categoryReferenceYear: 2026
      },
      databasePath
    )

    const firstNames = [
      'Alessandra Maria',
      'Bruno',
      'Carla',
      'Dario',
      'Elena Sofia',
      'Fabio',
      'Giulia',
      'Hector',
      'Ilaria',
      'Jacopo',
      'Karim',
      'Lucia'
    ]
    const lastNames = [
      'Della Valle Lunghissima',
      'Bianchi',
      'Verdi',
      'Neri',
      'Russo',
      'Esposito',
      'Romano',
      'Colombo',
      'Ricci',
      'Marino',
      'Greco',
      'Bruno'
    ]

    for (let index = 0; index < 48; index += 1) {
      await players.create({
        firstName: firstNames[index % firstNames.length] as string,
        lastName: `${lastNames[index % lastNames.length] as string} Numero ${index + 1}`,
        gender: index % 3 === 0 ? 'F' : 'M',
        birthYear: index % 11 === 0 ? 2012 : index % 13 === 0 ? 1955 : 1990,
        titleCategory: index % 7 === 0 ? 'CM' : 'NC',
        eloFide: index % 9 === 0 ? 0 : 2300 - index * 22,
        eloFsi: index % 9 === 0 ? 1500 : 0,
        federation: index % 5 === 0 ? 'SUI' : 'ITA',
        fideId: null,
        isActive: true,
        pausedRounds: [],
        tpn: index + 1
      })
    }

    await tournaments.setStatus('ACTIVE')
    await rounds.generate({ roundNumber: 1 })
    await rounds.publish(1)
    const state = await rounds.getState({ roundNumber: 1 })
    const matches = state.detail?.matches ?? []

    for (let index = 0; index < matches.length; index += 1) {
      const match = matches[index]
      if (match !== undefined && match.byeType === 'NONE') {
        const result =
          index % 4 === 0 ? '1-0' : index % 4 === 1 ? '1/2-1/2' : index % 4 === 2 ? '0-1' : '1-0'
        await rounds.enterResult({
          roundNumber: 1,
          tableNumber: match.tableNumber,
          result
        })
      }
    }

    const open = await session.getSnapshot()
    const recentId = preferences.get().recentTournaments[0]?.id ?? null
    const summary = {
      recentId,
      tournamentId: open?.tournament.id ?? snapshot.tournament.id,
      databasePath: open?.filePath ?? databasePath,
      matches: matches.length
    }
    writeFileSync(join(userData, 'seed-summary.json'), JSON.stringify(summary, null, 2))
    console.log(`SEED_JSON:${JSON.stringify(summary)}`)
  } finally {
    try {
      await session.close()
    } catch {
      // ignore
    }
    try {
      manager.close()
    } catch {
      // ignore
    }
  }
}

main().catch((error: unknown) => {
  console.error('[step6-seed] failed', error)
  process.exit(1)
})

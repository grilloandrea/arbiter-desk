import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  TournamentSettingsInput,
  TournamentUpdatedEvent
} from '../../src/shared/domain'
import { DatabaseManager } from '../../src/main/db/connection'
import { ImportService } from '../../src/main/services/importService'
import { InProcessPairingRunner } from '../../src/main/services/pairingRunner'
import { PlayerService } from '../../src/main/services/playerService'
import { PreferencesService } from '../../src/main/services/preferencesService'
import { RoundService } from '../../src/main/services/roundService'
import { TeamService } from '../../src/main/services/teamService'
import { TournamentService } from '../../src/main/services/tournamentService'
import { TournamentSession } from '../../src/main/services/tournamentSession'

export interface TempWorkspace {
  readonly directory: string
  readonly dataDirectory: string
  readonly manager: DatabaseManager
  readonly session: TournamentSession
  readonly preferences: PreferencesService
  readonly tournaments: TournamentService
  readonly players: PlayerService
  readonly teams: TeamService
  readonly imports: ImportService
  readonly rounds: RoundService
  readonly events: TournamentUpdatedEvent[]
  readonly databasePath: string
  cleanup: () => void
}

export function createTempWorkspace(): TempWorkspace {
  const directory = mkdtempSync(join(tmpdir(), 'arbiterdesk-test-'))
  const dataDirectory = join(directory, 'userData')
  const manager = new DatabaseManager()
  const session = new TournamentSession(manager)
  const preferences = new PreferencesService(dataDirectory)
  const events: TournamentUpdatedEvent[] = []
  const broadcast = (event: TournamentUpdatedEvent): void => {
    events.push(event)
  }
  const tournaments = new TournamentService(session, preferences, broadcast, 'test')
  const players = new PlayerService(session, broadcast)
  const teams = new TeamService(session, broadcast)
  const imports = new ImportService(session, broadcast)
  const rounds = new RoundService(
    session,
    broadcast,
    new InProcessPairingRunner()
  )

  return {
    directory,
    dataDirectory,
    manager,
    session,
    preferences,
    tournaments,
    players,
    teams,
    imports,
    rounds,
    events,
    databasePath: join(directory, 'torneo.db'),
    cleanup: () => {
      try {
        manager.close()
      } catch {
        // ignore cleanup errors
      }
      rmSync(directory, { recursive: true, force: true })
    }
  }
}

export function tournamentSettings(
  overrides: Partial<TournamentSettingsInput> = {}
): TournamentSettingsInput {
  return {
    name: 'Torneo Test',
    mode: 'INDIVIDUAL',
    pairingSystem: 'SWISS',
    roundRobinCycles: 1,
    totalRounds: 5,
    boardsPerTeam: 4,
    enforceBoardOrder: true,
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    initialRankingRule: 'FIDE_FSI',
    initialSeed: null,
    initialColor: 'W',
    tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
    byePointsMode: 0,
    categoryReferenceYear: 2026,
    ...overrides
  }
}

export function playerDraft(firstName: string, lastName: string, overrides = {}) {
  return {
    firstName,
    lastName,
    gender: 'M' as const,
    birthYear: 1990,
    titleCategory: 'NC' as const,
    eloFide: 1800,
    eloFsi: 0,
    federation: 'ITA',
    fideId: null,
    isActive: true,
    pausedRounds: [],
    ...overrides
  }
}

export function teamDraft(name: string, overrides = {}) {
  return {
    name,
    club: null,
    tpn: null,
    isWithdrawn: false,
    pausedRounds: [],
    ...overrides
  }
}

import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type {
  AppPreferences,
  RecentTournament,
  RemoveRecentResult,
  TournamentRecord,
  TournamentStatus
} from '../../shared/domain'

interface StoredRecentTournament {
  id: string
  tournamentId: string
  name: string
  filePath: string
  mode: TournamentRecord['mode']
  status: TournamentStatus
  openedAt: string
}

interface StoredPreferences {
  recentTournaments: StoredRecentTournament[]
  lastOpenDirectory: string | null
  lastExportDirectory: string | null
  lastImportDirectory: string | null
}

const DEFAULT_PREFERENCES: StoredPreferences = {
  recentTournaments: [],
  lastOpenDirectory: null,
  lastExportDirectory: null,
  lastImportDirectory: null
}

const MAX_RECENT = 12

function emptyPreferences(): StoredPreferences {
  return {
    ...DEFAULT_PREFERENCES,
    recentTournaments: []
  }
}

function isStoredRecent(value: unknown): value is StoredRecentTournament {
  if (value === null || typeof value !== 'object') {
    return false
  }

  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.tournamentId === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.filePath === 'string' &&
    (candidate.mode === 'INDIVIDUAL' || candidate.mode === 'TEAM') &&
    (candidate.status === 'SETUP' ||
      candidate.status === 'ACTIVE' ||
      candidate.status === 'COMPLETED') &&
    typeof candidate.openedAt === 'string'
  )
}

function parsePreferences(raw: unknown): StoredPreferences {
  if (raw === null || typeof raw !== 'object') {
    return emptyPreferences()
  }

  const candidate = raw as Record<string, unknown>
  const recentTournaments = Array.isArray(candidate.recentTournaments)
    ? candidate.recentTournaments.filter(isStoredRecent)
    : []

  const directory = (value: unknown): string | null =>
    typeof value === 'string' && value.trim() !== '' ? value : null

  return {
    recentTournaments: recentTournaments.slice(0, MAX_RECENT),
    lastOpenDirectory: directory(candidate.lastOpenDirectory),
    lastExportDirectory: directory(candidate.lastExportDirectory),
    lastImportDirectory: directory(candidate.lastImportDirectory)
  }
}

/**
 * Application preferences live in userData as a small JSON file. They are not
 * part of any tournament database and never leave the machine.
 */
export class PreferencesService {
  private readonly filePath: string

  constructor(private readonly userDataDirectory: string) {
    this.filePath = join(userDataDirectory, 'preferences.json')
  }

  private read(): StoredPreferences {
    if (!existsSync(this.filePath)) {
      return emptyPreferences()
    }

    try {
      return parsePreferences(JSON.parse(readFileSync(this.filePath, 'utf8')))
    } catch {
      return emptyPreferences()
    }
  }

  private write(preferences: StoredPreferences): void {
    mkdirSync(this.userDataDirectory, { recursive: true })
    const tempPath = join(this.userDataDirectory, `.preferences-${randomUUID()}.tmp`)
    writeFileSync(tempPath, JSON.stringify(preferences, null, 2), 'utf8')
    renameSync(tempPath, this.filePath)
  }

  get(): AppPreferences {
    const stored = this.read()

    return {
      recentTournaments: stored.recentTournaments.map((recent) => ({
        ...recent,
        fileName: basename(recent.filePath),
        missing: !existsSync(recent.filePath)
      })),
      lastOpenDirectory: stored.lastOpenDirectory,
      lastExportDirectory: stored.lastExportDirectory,
      lastImportDirectory: stored.lastImportDirectory
    }
  }

  removeRecent(recentId: string): RemoveRecentResult {
    const stored = this.read()
    const remaining = stored.recentTournaments.filter((recent) => recent.id !== recentId)

    if (remaining.length === stored.recentTournaments.length) {
      return { removed: false }
    }

    this.write({ ...stored, recentTournaments: remaining })
    return { removed: true }
  }

  findRecent(recentId: string): RecentTournament | null {
    return this.get().recentTournaments.find((recent) => recent.id === recentId) ?? null
  }

  recordOpen(tournament: TournamentRecord, filePath: string): void {
    const stored = this.read()
    const existing = stored.recentTournaments.find(
      (recent) => recent.filePath === filePath || recent.tournamentId === tournament.id
    )

    const entry: StoredRecentTournament = {
      id: existing?.id ?? randomUUID(),
      tournamentId: tournament.id,
      name: tournament.name,
      filePath,
      mode: tournament.mode,
      status: tournament.status,
      openedAt: new Date().toISOString()
    }

    stored.recentTournaments = [
      entry,
      ...stored.recentTournaments.filter((recent) => recent.id !== entry.id)
    ].slice(0, MAX_RECENT)
    this.write(stored)
  }

  updateRecentStatus(tournamentId: string, status: TournamentStatus): void {
    const stored = this.read()
    let changed = false

    stored.recentTournaments = stored.recentTournaments.map((recent) => {
      if (recent.tournamentId !== tournamentId) {
        return recent
      }

      changed = true
      return { ...recent, status }
    })

    if (changed) {
      this.write(stored)
    }
  }

  setLastDirectory(
    kind: 'open' | 'export' | 'import',
    directory: string
  ): void {
    const stored = this.read()

    if (kind === 'open') {
      stored.lastOpenDirectory = directory
    } else if (kind === 'export') {
      stored.lastExportDirectory = directory
    } else {
      stored.lastImportDirectory = directory
    }

    this.write(stored)
  }

  getPreferencesPath(): string {
    return this.filePath
  }

  getDirectory(): string {
    return dirname(this.filePath)
  }
}

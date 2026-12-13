import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { dirname, extname, resolve } from 'node:path'
import type { SqliteDatabase } from '../db/connection'
import { openTournamentDatabase } from '../db/connection'
import { runMigrations } from '../db/migrate'
import { verifyDatabaseCandidate } from './backupService'

const FORMAT = 'arbiterdesk-tournament'
const SCHEMA_VERSION = 1

type ColumnType = 'string' | 'number' | 'json'

interface ColumnSpec {
  readonly type: ColumnType
  readonly required: boolean
}

interface TableSpec {
  readonly columns: Readonly<Record<string, ColumnSpec>>
}

const COL = (type: ColumnType, required = true): ColumnSpec => ({ type, required })

const TABLE_SPECS: Readonly<Record<string, TableSpec>> = {
  tournaments: {
    columns: {
      id: COL('string'),
      name: COL('string'),
      mode: COL('string'),
      pairing_system: COL('string'),
      pairing_ruleset: COL('string'),
      tiebreak_ruleset: COL('string'),
      round_robin_cycles: COL('number'),
      total_rounds: COL('number'),
      boards_per_team: COL('number'),
      enforce_board_order: COL('number'),
      scoring_game: COL('string'),
      scoring_match: COL('string'),
      initial_ranking_rule: COL('string'),
      initial_seed: COL('string', false),
      initial_color: COL('string'),
      tie_breaks: COL('json'),
      bye_points_mode: COL('number'),
      category_reference_year: COL('number', false),
      status: COL('string'),
      revision: COL('number'),
      created_at: COL('string'),
      updated_at: COL('string')
    }
  },
  teams: {
    columns: {
      id: COL('string'),
      tournament_id: COL('string'),
      tpn: COL('number'),
      name: COL('string'),
      club: COL('string', false),
      average_elo: COL('number'),
      average_elo_sum: COL('number'),
      average_elo_count: COL('number'),
      is_withdrawn: COL('number'),
      paused_rounds: COL('json'),
      created_at: COL('string')
    }
  },
  players: {
    columns: {
      id: COL('string'),
      tournament_id: COL('string'),
      team_id: COL('string', false),
      tpn: COL('number', false),
      roster_order: COL('number', false),
      first_name: COL('string'),
      last_name: COL('string'),
      gender: COL('string'),
      birth_year: COL('number', false),
      title_category: COL('string'),
      elo_fide: COL('number'),
      elo_fsi: COL('number'),
      federation: COL('string'),
      fide_id: COL('string', false),
      is_active: COL('number'),
      paused_rounds: COL('json'),
      created_at: COL('string'),
      updated_at: COL('string')
    }
  },
  rounds: {
    columns: {
      id: COL('string'),
      tournament_id: COL('string'),
      round_number: COL('number'),
      status: COL('string'),
      engine_version: COL('string', false),
      input_hash: COL('string', false),
      pairing_seed: COL('string', false),
      generated_at: COL('string', false),
      published_at: COL('string', false),
      completed_at: COL('string', false)
    }
  },
  matches: {
    columns: {
      id: COL('string'),
      round_id: COL('string'),
      table_number: COL('number'),
      white_entity_id: COL('string'),
      black_entity_id: COL('string', false),
      white_match_pts_x2: COL('number'),
      black_match_pts_x2: COL('number'),
      white_board_pts_x2: COL('number'),
      black_board_pts_x2: COL('number'),
      bye_type: COL('string'),
      origin: COL('string'),
      is_manual: COL('number'),
      created_at: COL('string'),
      updated_at: COL('string')
    }
  },
  games: {
    columns: {
      id: COL('string'),
      match_id: COL('string'),
      board_number: COL('number'),
      white_player_id: COL('string', false),
      black_player_id: COL('string', false),
      result: COL('string'),
      created_at: COL('string'),
      updated_at: COL('string')
    }
  },
  pairing_warnings: {
    columns: {
      id: COL('string'),
      round_id: COL('string'),
      match_id: COL('string', false),
      entity_id: COL('string', false),
      code: COL('string'),
      severity: COL('string'),
      details_json: COL('json'),
      acknowledged: COL('number'),
      created_at: COL('string')
    }
  },
  audit_log: {
    columns: {
      id: COL('string'),
      tournament_id: COL('string'),
      revision: COL('number'),
      action: COL('string'),
      entity_type: COL('string', false),
      entity_id: COL('string', false),
      payload_json: COL('json'),
      created_at: COL('string')
    }
  }
}

const TABLE_ORDER = [
  'tournaments',
  'teams',
  'players',
  'rounds',
  'matches',
  'games',
  'pairing_warnings',
  'audit_log'
] as const

export interface PortableTournament {
  readonly format: typeof FORMAT
  readonly schemaVersion: typeof SCHEMA_VERSION
  readonly exportedAt: string
  readonly appVersion: string
  readonly rulesets: {
    readonly pairing: string
    readonly tiebreak: string
  }
  readonly tables: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>
}

function readTable(database: SqliteDatabase, table: string): readonly Record<string, unknown>[] {
  return database.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[]
}

export function buildPortableTournament(
  database: SqliteDatabase,
  appVersion: string
): PortableTournament {
  const tournamentRows = readTable(database, 'tournaments')

  if (tournamentRows.length !== 1) {
    throw new Error('A tournament database must contain exactly one tournament')
  }

  const tournament = tournamentRows[0]
  const tables = Object.fromEntries(
    TABLE_ORDER.map((table) => [table, readTable(database, table)])
  )

  return {
    format: FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    rulesets: {
      pairing: String(tournament.pairing_ruleset),
      tiebreak: String(tournament.tiebreak_ruleset)
    },
    tables
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const directory = dirname(resolve(filePath))
  mkdirSync(directory, { recursive: true })
  const tempPath = `${filePath}.${randomUUID()}.tmp`
  writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8')
  renameSync(tempPath, filePath)
}

export function exportPortableJson(
  database: SqliteDatabase,
  filePath: string,
  appVersion: string
): void {
  const destination = extname(filePath).toLowerCase() === '.json' ? filePath : `${filePath}.json`
  writeJsonAtomic(destination, buildPortableTournament(database, appVersion))
}

function assertObject(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object`)
  }

  return value as Record<string, unknown>
}

function validateTables(tablesValue: unknown): Record<string, readonly Record<string, unknown>[]> {
  const tables = assertObject(tablesValue, 'tables')
  const known = new Set(TABLE_ORDER)
  const result: Record<string, readonly Record<string, unknown>[]> = {}

  for (const key of Object.keys(tables)) {
    if (!known.has(key as (typeof TABLE_ORDER)[number])) {
      throw new Error(`Unknown portable table: ${key}`)
    }
  }

  for (const table of TABLE_ORDER) {
    const rows = tables[table]

    if (!Array.isArray(rows)) {
      throw new Error(`Portable table ${table} must be an array`)
    }

    const spec = TABLE_SPECS[table]

    for (const rowValue of rows) {
      const row = assertObject(rowValue, `${table} row`)

      for (const [column, columnSpec] of Object.entries(spec.columns)) {
        const value = row[column]

        if (value === null || value === undefined) {
          if (columnSpec.required) {
            throw new Error(`${table}.${column} is required`)
          }
          continue
        }

        if (columnSpec.type === 'string' && typeof value !== 'string') {
          throw new Error(`${table}.${column} must be a string`)
        }

        if (
          columnSpec.type === 'number' &&
          (typeof value !== 'number' || !Number.isFinite(value))
        ) {
          throw new Error(`${table}.${column} must be a finite number`)
        }

        if (columnSpec.type === 'json') {
          if (typeof value !== 'string') {
            throw new Error(`${table}.${column} must be JSON text`)
          }

          try {
            JSON.parse(value)
          } catch {
            throw new Error(`${table}.${column} contains invalid JSON`)
          }
        }
      }
    }

    result[table] = rows as readonly Record<string, unknown>[]
  }

  if (result.tournaments.length !== 1) {
    throw new Error('Portable document must contain exactly one tournament')
  }

  validateReferences(result)
  return result
}

function ids(rows: readonly Record<string, unknown>[]): Set<string> {
  return new Set(rows.map((row) => String(row.id)))
}

function validateReferences(
  tables: Readonly<Record<string, readonly Record<string, unknown>[]>>
): void {
  const tournament = tables.tournaments[0]
  const tournamentId = String(tournament.id)
  const mode = String(tournament.mode)
  const teamIds = ids(tables.teams)
  const playerIds = ids(tables.players)
  const roundIds = ids(tables.rounds)
  const matchIds = ids(tables.matches)
  const participants = mode === 'TEAM' ? teamIds : playerIds

  for (const team of tables.teams) {
    if (String(team.tournament_id) !== tournamentId) {
      throw new Error('Team references an unknown tournament')
    }
  }

  for (const player of tables.players) {
    if (String(player.tournament_id) !== tournamentId) {
      throw new Error('Player references an unknown tournament')
    }

    if (player.team_id !== null && !teamIds.has(String(player.team_id))) {
      throw new Error('Player references an unknown team')
    }
  }

  for (const round of tables.rounds) {
    if (String(round.tournament_id) !== tournamentId) {
      throw new Error('Round references an unknown tournament')
    }
  }

  for (const match of tables.matches) {
    if (!roundIds.has(String(match.round_id))) {
      throw new Error('Match references an unknown round')
    }

    if (!participants.has(String(match.white_entity_id))) {
      throw new Error('Match references an unknown white participant')
    }

    if (
      match.black_entity_id !== null &&
      !participants.has(String(match.black_entity_id))
    ) {
      throw new Error('Match references an unknown black participant')
    }
  }

  for (const game of tables.games) {
    if (!matchIds.has(String(game.match_id))) {
      throw new Error('Game references an unknown match')
    }

    if (game.white_player_id !== null && !playerIds.has(String(game.white_player_id))) {
      throw new Error('Game references an unknown white player')
    }

    if (game.black_player_id !== null && !playerIds.has(String(game.black_player_id))) {
      throw new Error('Game references an unknown black player')
    }
  }

  for (const warning of tables.pairing_warnings) {
    if (!roundIds.has(String(warning.round_id))) {
      throw new Error('Warning references an unknown round')
    }

    if (warning.match_id !== null && !matchIds.has(String(warning.match_id))) {
      throw new Error('Warning references an unknown match')
    }
  }

  for (const audit of tables.audit_log) {
    if (String(audit.tournament_id) !== tournamentId) {
      throw new Error('Audit entry references an unknown tournament')
    }
  }
}

function insertRows(
  database: SqliteDatabase,
  table: string,
  rows: readonly Record<string, unknown>[]
): void {
  if (rows.length === 0) {
    return
  }

  const columns = Object.keys(TABLE_SPECS[table].columns)
  const statement = database.prepare(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
  )

  for (const row of rows) {
    statement.run(columns.map((column) => row[column] ?? null))
  }
}

/**
 * Writes a validated portable document into a new database at destinationPath.
 * All inserts share one transaction; any failure leaves no database behind.
 */
export function importPortableJson(
  sourcePath: string,
  destinationPath: string
): { tournamentId: string; destinationPath: string } {
  const raw = JSON.parse(readFileSync(sourcePath, 'utf8')) as unknown
  const document = assertObject(raw, 'portable document')

  if (document.format !== FORMAT) {
    throw new Error('Unsupported portable document format')
  }

  if (document.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`Unsupported portable schema version: ${String(document.schemaVersion)}`)
  }

  const tables = validateTables(document.tables)
  const tournament = tables.tournaments[0]
  const pairingRuleset = String(tournament.pairing_ruleset)
  const tiebreakRuleset = String(tournament.tiebreak_ruleset)

  if (pairingRuleset !== 'CUSTOM_WEIGHTED_SWISS_V1') {
    throw new Error(`Unsupported pairing ruleset: ${pairingRuleset}`)
  }

  if (tiebreakRuleset !== 'SIMPLIFIED_C07_V1') {
    throw new Error(`Unsupported tie-break ruleset: ${tiebreakRuleset}`)
  }

  const destination = resolve(destinationPath)
  mkdirSync(dirname(destination), { recursive: true })
  const tempPath = `${destination}.${randomUUID()}.tmp.db`

  if (existsSync(tempPath)) {
    rmSync(tempPath, { force: true })
  }

  const database = openTournamentDatabase(tempPath)

  try {
    runMigrations(database)
    const transaction = database.transaction(() => {
      for (const table of TABLE_ORDER) {
        insertRows(database, table, tables[table])
      }
    })
    transaction()
  } catch (error) {
    database.close()
    rmSync(tempPath, { force: true })
    throw error
  } finally {
    if (database.open) {
      database.close()
    }
  }

  verifyDatabaseCandidate(tempPath)

  for (const suffix of ['', '-wal', '-shm']) {
    if (existsSync(`${destination}${suffix}`)) {
      rmSync(`${destination}${suffix}`, { force: true })
    }
  }

  renameSync(tempPath, destination)

  for (const suffix of ['-wal', '-shm']) {
    if (existsSync(`${tempPath}${suffix}`)) {
      rmSync(`${tempPath}${suffix}`, { force: true })
    }
  }

  return {
    tournamentId: String(tournament.id),
    destinationPath: destination
  }
}

import type { SqliteDatabase } from '../connection'
import {
  mapRoundSummaryRow,
  mapTournamentRow,
  type RoundSummaryRow,
  type TournamentRow
} from '../mappers'
import type {
  RoundSummary,
  TournamentRecord,
  TournamentSettingsInput,
  TournamentStatus
} from '../../../shared/domain'

export function findTournamentRow(database: SqliteDatabase): TournamentRow | null {
  const rows = database
    .prepare('SELECT * FROM tournaments LIMIT 2')
    .all() as TournamentRow[]

  if (rows.length > 1) {
    throw new Error('A tournament database must contain exactly one tournament')
  }

  return rows[0] ?? null
}

export function getTournament(database: SqliteDatabase): TournamentRecord {
  const row = findTournamentRow(database)

  if (row === null) {
    throw new Error('No tournament exists in this database')
  }

  return mapTournamentRow(row)
}

export function insertTournament(
  database: SqliteDatabase,
  tournament: TournamentRecord
): void {
  database
    .prepare(
      `INSERT INTO tournaments (
        id, name, mode, pairing_system, pairing_ruleset, tiebreak_ruleset,
        round_robin_cycles, total_rounds, boards_per_team, enforce_board_order,
        scoring_game, scoring_match, initial_ranking_rule, initial_seed, initial_color,
        tie_breaks, bye_points_mode, category_reference_year, status, revision,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      tournament.id,
      tournament.name,
      tournament.mode,
      tournament.pairingSystem,
      tournament.pairingRuleset,
      tournament.tiebreakRuleset,
      tournament.roundRobinCycles,
      tournament.totalRounds,
      tournament.boardsPerTeam,
      tournament.enforceBoardOrder ? 1 : 0,
      tournament.scoringGame,
      tournament.scoringMatch,
      tournament.initialRankingRule,
      tournament.initialSeed,
      tournament.initialColor,
      JSON.stringify(tournament.tieBreaks),
      tournament.byePointsMode,
      tournament.categoryReferenceYear,
      tournament.status,
      tournament.revision,
      tournament.createdAt,
      tournament.updatedAt
    )
}

export function updateTournamentSettings(
  database: SqliteDatabase,
  settings: TournamentSettingsInput
): void {
  database
    .prepare(
      `UPDATE tournaments SET
        name = ?, mode = ?, pairing_system = ?, round_robin_cycles = ?,
        total_rounds = ?, boards_per_team = ?, enforce_board_order = ?,
        scoring_game = ?, scoring_match = ?, initial_ranking_rule = ?,
        initial_seed = ?, initial_color = ?, tie_breaks = ?, bye_points_mode = ?,
        category_reference_year = ?
      WHERE id = (SELECT id FROM tournaments LIMIT 1)`
    )
    .run(
      settings.name,
      settings.mode,
      settings.pairingSystem,
      settings.roundRobinCycles,
      settings.totalRounds,
      settings.boardsPerTeam,
      settings.enforceBoardOrder ? 1 : 0,
      settings.scoringGame,
      settings.scoringMatch,
      settings.initialRankingRule,
      settings.initialSeed ?? null,
      settings.initialColor,
      JSON.stringify(settings.tieBreaks),
      settings.byePointsMode,
      settings.categoryReferenceYear ?? null
    )
}

export function updateTournamentStatus(
  database: SqliteDatabase,
  status: TournamentStatus
): void {
  database
    .prepare('UPDATE tournaments SET status = ? WHERE id = (SELECT id FROM tournaments LIMIT 1)')
    .run(status)
}

export function hasPublishedRound(database: SqliteDatabase): boolean {
  const row = database
    .prepare(
      "SELECT 1 AS found FROM rounds WHERE status IN ('PUBLISHED','COMPLETED') LIMIT 1"
    )
    .get() as { found: number } | undefined

  return row !== undefined
}

export function hasAnyRound(database: SqliteDatabase): boolean {
  const row = database
    .prepare('SELECT 1 AS found FROM rounds LIMIT 1')
    .get() as { found: number } | undefined

  return row !== undefined
}

export function listRoundSummaries(database: SqliteDatabase): RoundSummary[] {
  const rows = database
    .prepare(
      `SELECT r.id, r.round_number, r.status,
        (SELECT COUNT(*) FROM matches m WHERE m.round_id = r.id) AS match_count,
        r.generated_at, r.published_at, r.completed_at
       FROM rounds r
       ORDER BY r.round_number ASC`
    )
    .all() as RoundSummaryRow[]

  return rows.map(mapRoundSummaryRow)
}

export function countRows(database: SqliteDatabase): {
  teams: number
  players: number
  rounds: number
  matches: number
  games: number
} {
  const read = (table: string): number => {
    const row = database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
      count: number
    }
    return row.count
  }

  return {
    teams: read('teams'),
    players: read('players'),
    rounds: read('rounds'),
    matches: read('matches'),
    games: read('games')
  }
}

import type { SqliteDatabase } from '../connection'
import type {
  GameResult,
  MatchByeType,
  MatchOrigin,
  RoundStatus
} from '../../../shared/domain'

export interface RoundRow {
  id: string
  tournament_id: string
  round_number: number
  status: string
  engine_version: string | null
  input_hash: string | null
  pairing_seed: string | null
  generated_at: string | null
  published_at: string | null
  completed_at: string | null
}

export interface MatchRow {
  id: string
  round_id: string
  table_number: number
  white_entity_id: string
  black_entity_id: string | null
  white_match_pts_x2: number
  black_match_pts_x2: number
  white_board_pts_x2: number
  black_board_pts_x2: number
  bye_type: string
  origin: string
  is_manual: number
  created_at: string
  updated_at: string
}

export interface GameRow {
  id: string
  match_id: string
  board_number: number
  white_player_id: string | null
  black_player_id: string | null
  result: string
  created_at: string
  updated_at: string
}

export interface PairingWarningRow {
  id: string
  round_id: string
  match_id: string | null
  entity_id: string | null
  code: string
  severity: string
  details_json: string
  acknowledged: number
  created_at: string
}

export function listRoundRows(database: SqliteDatabase): RoundRow[] {
  return database
    .prepare('SELECT * FROM rounds ORDER BY round_number ASC')
    .all() as RoundRow[]
}

export function findRoundRow(
  database: SqliteDatabase,
  roundNumber: number
): RoundRow | null {
  const row = database
    .prepare('SELECT * FROM rounds WHERE round_number = ?')
    .get(roundNumber) as RoundRow | undefined

  return row ?? null
}

export function insertRoundRow(database: SqliteDatabase, row: RoundRow): void {
  database
    .prepare(
      `INSERT INTO rounds (
        id, tournament_id, round_number, status, engine_version, input_hash,
        pairing_seed, generated_at, published_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.id,
      row.tournament_id,
      row.round_number,
      row.status,
      row.engine_version,
      row.input_hash,
      row.pairing_seed,
      row.generated_at,
      row.published_at,
      row.completed_at
    )
}

export function updateRoundGenerated(
  database: SqliteDatabase,
  roundId: string,
  input: {
    status: RoundStatus
    engineVersion: string | null
    inputHash: string | null
    pairingSeed: string | null
    generatedAt: string
  }
): void {
  database
    .prepare(
      `UPDATE rounds SET
        status = ?, engine_version = ?, input_hash = ?, pairing_seed = ?,
        generated_at = ?, published_at = NULL, completed_at = NULL
       WHERE id = ?`
    )
    .run(
      input.status,
      input.engineVersion,
      input.inputHash,
      input.pairingSeed,
      input.generatedAt,
      roundId
    )
}

export function updateRoundStatus(
  database: SqliteDatabase,
  roundId: string,
  status: RoundStatus,
  field: 'published_at' | 'completed_at' | null,
  timestamp: string | null
): void {
  if (field === 'published_at') {
    database
      .prepare('UPDATE rounds SET status = ?, published_at = ? WHERE id = ?')
      .run(status, timestamp, roundId)
    return
  }

  if (field === 'completed_at') {
    database
      .prepare('UPDATE rounds SET status = ?, completed_at = ? WHERE id = ?')
      .run(status, timestamp, roundId)
    return
  }

  database.prepare('UPDATE rounds SET status = ? WHERE id = ?').run(status, roundId)
}

export function deleteRoundContent(database: SqliteDatabase, roundId: string): void {
  database
    .prepare(
      'DELETE FROM games WHERE match_id IN (SELECT id FROM matches WHERE round_id = ?)'
    )
    .run(roundId)
  database.prepare('DELETE FROM pairing_warnings WHERE round_id = ?').run(roundId)
  database.prepare('DELETE FROM matches WHERE round_id = ?').run(roundId)
}

export function listMatchRows(database: SqliteDatabase, roundId: string): MatchRow[] {
  return database
    .prepare('SELECT * FROM matches WHERE round_id = ? ORDER BY table_number ASC')
    .all(roundId) as MatchRow[]
}

export function listAllMatchRows(database: SqliteDatabase): MatchRow[] {
  return database
    .prepare('SELECT * FROM matches ORDER BY table_number ASC')
    .all() as MatchRow[]
}

export function listGameRows(database: SqliteDatabase, matchId: string): GameRow[] {
  return database
    .prepare('SELECT * FROM games WHERE match_id = ? ORDER BY board_number ASC')
    .all(matchId) as GameRow[]
}

export function listAllGameRows(database: SqliteDatabase): GameRow[] {
  return database
    .prepare('SELECT * FROM games ORDER BY board_number ASC')
    .all() as GameRow[]
}

export function insertMatchRow(database: SqliteDatabase, row: MatchRow): void {
  database
    .prepare(
      `INSERT INTO matches (
        id, round_id, table_number, white_entity_id, black_entity_id,
        white_match_pts_x2, black_match_pts_x2, white_board_pts_x2, black_board_pts_x2,
        bye_type, origin, is_manual, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.id,
      row.round_id,
      row.table_number,
      row.white_entity_id,
      row.black_entity_id,
      row.white_match_pts_x2,
      row.black_match_pts_x2,
      row.white_board_pts_x2,
      row.black_board_pts_x2,
      row.bye_type,
      row.origin,
      row.is_manual,
      row.created_at,
      row.updated_at
    )
}

export interface MatchPointUpdate {
  readonly whiteMatchPointsX2: number
  readonly blackMatchPointsX2: number
  readonly whiteBoardPointsX2: number
  readonly blackBoardPointsX2: number
  readonly updatedAt: string
}

export function updateMatchTotals(
  database: SqliteDatabase,
  matchId: string,
  update: MatchPointUpdate
): void {
  database
    .prepare(
      `UPDATE matches SET
        white_match_pts_x2 = ?, black_match_pts_x2 = ?,
        white_board_pts_x2 = ?, black_board_pts_x2 = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      update.whiteMatchPointsX2,
      update.blackMatchPointsX2,
      update.whiteBoardPointsX2,
      update.blackBoardPointsX2,
      update.updatedAt,
      matchId
    )
}

export function updateMatchShape(
  database: SqliteDatabase,
  matchId: string,
  input: {
    whiteEntityId: string
    blackEntityId: string | null
    byeType: MatchByeType
    origin: MatchOrigin
    isManual: boolean
    updatedAt: string
  }
): void {
  database
    .prepare(
      `UPDATE matches SET
        white_entity_id = ?, black_entity_id = ?, bye_type = ?, origin = ?,
        is_manual = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      input.whiteEntityId,
      input.blackEntityId,
      input.byeType,
      input.origin,
      input.isManual ? 1 : 0,
      input.updatedAt,
      matchId
    )
}

export function deleteGamesForMatch(database: SqliteDatabase, matchId: string): void {
  database.prepare('DELETE FROM games WHERE match_id = ?').run(matchId)
}

export function insertGameRow(database: SqliteDatabase, row: GameRow): void {
  database
    .prepare(
      `INSERT INTO games (
        id, match_id, board_number, white_player_id, black_player_id, result,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.id,
      row.match_id,
      row.board_number,
      row.white_player_id,
      row.black_player_id,
      row.result,
      row.created_at,
      row.updated_at
    )
}

export function updateGameRow(
  database: SqliteDatabase,
  gameId: string,
  whitePlayerId: string | null,
  blackPlayerId: string | null,
  result: GameResult,
  updatedAt: string
): void {
  database
    .prepare(
      `UPDATE games SET
        white_player_id = ?, black_player_id = ?, result = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(whitePlayerId, blackPlayerId, result, updatedAt, gameId)
}

export function updateGameResult(
  database: SqliteDatabase,
  gameId: string,
  result: GameResult,
  updatedAt: string
): void {
  database
    .prepare('UPDATE games SET result = ?, updated_at = ? WHERE id = ?')
    .run(result, updatedAt, gameId)
}

export function listWarningRows(
  database: SqliteDatabase,
  roundId: string
): PairingWarningRow[] {
  return database
    .prepare(
      'SELECT * FROM pairing_warnings WHERE round_id = ? ORDER BY created_at ASC, code ASC'
    )
    .all(roundId) as PairingWarningRow[]
}

export function insertWarningRow(
  database: SqliteDatabase,
  row: PairingWarningRow
): void {
  database
    .prepare(
      `INSERT INTO pairing_warnings (
        id, round_id, match_id, entity_id, code, severity, details_json,
        acknowledged, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      row.id,
      row.round_id,
      row.match_id,
      row.entity_id,
      row.code,
      row.severity,
      row.details_json,
      row.acknowledged,
      row.created_at
    )
}

export function acknowledgeWarningRow(
  database: SqliteDatabase,
  roundId: string,
  warningId: string
): boolean {
  const result = database
    .prepare(
      'UPDATE pairing_warnings SET acknowledged = 1 WHERE id = ? AND round_id = ?'
    )
    .run(warningId, roundId)

  return result.changes === 1
}

export function deleteRoundWarnings(
  database: SqliteDatabase,
  roundId: string
): void {
  database.prepare('DELETE FROM pairing_warnings WHERE round_id = ?').run(roundId)
}

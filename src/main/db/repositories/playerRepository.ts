import type { SqliteDatabase } from '../connection'
import { mapPlayerRow, type PlayerRow } from '../mappers'
import type { PlayerDraft, PlayerRecord } from '../../../shared/domain'

export function listPlayers(database: SqliteDatabase): PlayerRecord[] {
  const rows = database
    .prepare(
      `SELECT * FROM players
       ORDER BY COALESCE(tpn, 2147483647), team_id, roster_order, last_name, first_name`
    )
    .all() as PlayerRow[]

  return rows.map(mapPlayerRow)
}

export function listPlayersByTeam(
  database: SqliteDatabase,
  teamId: string
): PlayerRecord[] {
  const rows = database
    .prepare('SELECT * FROM players WHERE team_id = ? ORDER BY roster_order ASC')
    .all(teamId) as PlayerRow[]

  return rows.map(mapPlayerRow)
}

export function getPlayer(database: SqliteDatabase, playerId: string): PlayerRecord {
  const row = database.prepare('SELECT * FROM players WHERE id = ?').get(playerId) as
    | PlayerRow
    | undefined

  if (row === undefined) {
    throw new Error(`Player not found: ${playerId}`)
  }

  return mapPlayerRow(row)
}

export function nextIndividualTpn(database: SqliteDatabase): number {
  const row = database
    .prepare('SELECT COALESCE(MAX(tpn), 0) + 1 AS next FROM players')
    .get() as { next: number }

  return row.next
}

export function nextRosterOrder(database: SqliteDatabase, teamId: string): number {
  const row = database
    .prepare(
      'SELECT COALESCE(MAX(roster_order), 0) + 1 AS next FROM players WHERE team_id = ?'
    )
    .get(teamId) as { next: number }

  return row.next
}

export function insertPlayer(
  database: SqliteDatabase,
  player: PlayerRecord
): void {
  database
    .prepare(
      `INSERT INTO players (
        id, tournament_id, team_id, tpn, roster_order, first_name, last_name,
        gender, birth_year, title_category, elo_fide, elo_fsi, federation,
        fide_id, is_active, paused_rounds, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      player.id,
      player.tournamentId,
      player.teamId,
      player.tpn,
      player.rosterOrder,
      player.firstName,
      player.lastName,
      player.gender,
      player.birthYear,
      player.titleCategory,
      player.eloFide,
      player.eloFsi,
      player.federation,
      player.fideId,
      player.isActive ? 1 : 0,
      JSON.stringify(player.pausedRounds),
      player.createdAt,
      player.updatedAt
    )
}

export function updatePlayer(
  database: SqliteDatabase,
  playerId: string,
  draft: PlayerDraft,
  updatedAt: string
): void {
  database
    .prepare(
      `UPDATE players SET
        team_id = ?, tpn = ?, roster_order = ?, first_name = ?, last_name = ?,
        gender = ?, birth_year = ?, title_category = ?, elo_fide = ?, elo_fsi = ?,
        federation = ?, fide_id = ?, is_active = ?, paused_rounds = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      draft.teamId ?? null,
      draft.tpn ?? null,
      draft.rosterOrder ?? null,
      draft.firstName,
      draft.lastName,
      draft.gender,
      draft.birthYear,
      draft.titleCategory,
      draft.eloFide,
      draft.eloFsi,
      draft.federation,
      draft.fideId,
      draft.isActive ? 1 : 0,
      JSON.stringify(draft.pausedRounds),
      updatedAt,
      playerId
    )
}

export function deletePlayer(database: SqliteDatabase, playerId: string): void {
  database.prepare('DELETE FROM players WHERE id = ?').run(playerId)
}

export function updatePlayerAvailability(
  database: SqliteDatabase,
  playerId: string,
  isActive: boolean,
  pausedRounds: readonly number[],
  updatedAt: string
): void {
  database
    .prepare(
      'UPDATE players SET is_active = ?, paused_rounds = ?, updated_at = ? WHERE id = ?'
    )
    .run(isActive ? 1 : 0, JSON.stringify(pausedRounds), updatedAt, playerId)
}

export function playerHasGames(database: SqliteDatabase, playerId: string): boolean {
  const row = database
    .prepare(
      `SELECT 1 AS found FROM games
       WHERE white_player_id = ? OR black_player_id = ?
       LIMIT 1`
    )
    .get(playerId, playerId) as { found: number } | undefined

  return row !== undefined
}

export function reorderPlayerTpns(
  database: SqliteDatabase,
  orderedIds: readonly string[]
): void {
  const update = database.prepare('UPDATE players SET tpn = ? WHERE id = ?')
  const offset = 1_000_000

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(offset + index, orderedIds[index])
  }

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(index + 1, orderedIds[index])
  }
}

export function reorderRoster(
  database: SqliteDatabase,
  teamId: string,
  orderedIds: readonly string[]
): void {
  const update = database.prepare(
    'UPDATE players SET roster_order = ? WHERE id = ? AND team_id = ?'
  )
  const offset = 1_000_000

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(offset + index, orderedIds[index], teamId)
  }

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(index + 1, orderedIds[index], teamId)
  }
}

export interface DuplicatePlayerKey {
  readonly fideId: string | null
  readonly firstName: string
  readonly lastName: string
  readonly birthYear: number | null
}

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US')
    .trim()
    .replace(/\s+/g, ' ')
}

export function findDuplicatePlayer(
  database: SqliteDatabase,
  key: DuplicatePlayerKey,
  excludeId?: string
): PlayerRecord | null {
  if (key.fideId !== null && key.fideId.trim() !== '') {
    const row = database
      .prepare(
        `SELECT * FROM players
         WHERE fide_id = ? COLLATE NOCASE AND (? IS NULL OR id <> ?)
         LIMIT 1`
      )
      .get(key.fideId.trim(), excludeId ?? null, excludeId ?? null) as PlayerRow | undefined

    if (row !== undefined) {
      return mapPlayerRow(row)
    }
  }

  const rows = database.prepare('SELECT * FROM players').all() as PlayerRow[]
  const target = `${normalize(key.lastName)} ${normalize(key.firstName)}`

  for (const row of rows) {
    if (excludeId !== undefined && row.id === excludeId) {
      continue
    }

    if (row.birth_year !== key.birthYear) {
      continue
    }

    if (`${normalize(row.last_name)} ${normalize(row.first_name)}` === target) {
      return mapPlayerRow(row)
    }
  }

  return null
}

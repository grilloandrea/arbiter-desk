import type { SqliteDatabase } from '../connection'
import { mapTeamRow, type TeamRow } from '../mappers'
import type { TeamDraft, TeamRecord } from '../../../shared/domain'

export function listTeams(database: SqliteDatabase): TeamRecord[] {
  const rows = database
    .prepare('SELECT * FROM teams ORDER BY tpn ASC')
    .all() as TeamRow[]

  return rows.map(mapTeamRow)
}

export function getTeam(database: SqliteDatabase, teamId: string): TeamRecord {
  const row = database.prepare('SELECT * FROM teams WHERE id = ?').get(teamId) as
    | TeamRow
    | undefined

  if (row === undefined) {
    throw new Error(`Team not found: ${teamId}`)
  }

  return mapTeamRow(row)
}

export function nextTeamTpn(database: SqliteDatabase): number {
  const row = database
    .prepare('SELECT COALESCE(MAX(tpn), 0) + 1 AS next FROM teams')
    .get() as { next: number }

  return row.next
}

export function insertTeam(
  database: SqliteDatabase,
  team: TeamRecord
): void {
  database
    .prepare(
      `INSERT INTO teams (
        id, tournament_id, tpn, name, club, average_elo, average_elo_sum,
        average_elo_count, is_withdrawn, paused_rounds, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      team.id,
      team.tournamentId,
      team.tpn,
      team.name,
      team.club,
      team.averageElo,
      team.averageEloSum,
      team.averageEloCount,
      team.isWithdrawn ? 1 : 0,
      JSON.stringify(team.pausedRounds),
      team.createdAt
    )
}

export function updateTeam(
  database: SqliteDatabase,
  teamId: string,
  draft: TeamDraft
): void {
  database
    .prepare(
      `UPDATE teams SET
        name = ?, club = ?, tpn = COALESCE(?, tpn), is_withdrawn = ?, paused_rounds = ?
       WHERE id = ?`
    )
    .run(
      draft.name,
      draft.club,
      draft.tpn ?? null,
      draft.isWithdrawn ? 1 : 0,
      JSON.stringify(draft.pausedRounds),
      teamId
    )
}

export function deleteTeam(database: SqliteDatabase, teamId: string): void {
  database.prepare('DELETE FROM teams WHERE id = ?').run(teamId)
}

export function updateTeamAvailability(
  database: SqliteDatabase,
  teamId: string,
  isWithdrawn: boolean,
  pausedRounds: readonly number[]
): void {
  database
    .prepare(
      'UPDATE teams SET is_withdrawn = ?, paused_rounds = ? WHERE id = ?'
    )
    .run(isWithdrawn ? 1 : 0, JSON.stringify(pausedRounds), teamId)
}

export function teamHasPlayers(database: SqliteDatabase, teamId: string): boolean {
  const row = database
    .prepare('SELECT 1 AS found FROM players WHERE team_id = ? LIMIT 1')
    .get(teamId) as { found: number } | undefined

  return row !== undefined
}

export function teamHasMatches(database: SqliteDatabase, teamId: string): boolean {
  const row = database
    .prepare(
      `SELECT 1 AS found FROM matches
       WHERE white_entity_id = ? OR black_entity_id = ?
       LIMIT 1`
    )
    .get(teamId, teamId) as { found: number } | undefined

  return row !== undefined
}

export function recalculateTeamAverage(
  database: SqliteDatabase,
  teamId: string,
  boardsPerTeam: number
): void {
  const rows = database
    .prepare(
      `SELECT CASE WHEN elo_fide > 0 THEN elo_fide ELSE elo_fsi END AS elo
       FROM players
       WHERE team_id = ? AND is_active = 1
       ORDER BY roster_order ASC
       LIMIT ?`
    )
    .all(teamId, boardsPerTeam) as { elo: number }[]

  const sum = rows.reduce((total, row) => total + row.elo, 0)
  const count = rows.length
  const average = count === 0 ? 0 : sum / count

  database
    .prepare(
      `UPDATE teams SET average_elo = ?, average_elo_sum = ?, average_elo_count = ?
       WHERE id = ?`
    )
    .run(average, sum, count, teamId)
}

export function recalculateAllTeamAverages(
  database: SqliteDatabase,
  boardsPerTeam: number
): void {
  const rows = database.prepare('SELECT id FROM teams').all() as { id: string }[]

  for (const row of rows) {
    recalculateTeamAverage(database, row.id, boardsPerTeam)
  }
}

export function reorderTeams(
  database: SqliteDatabase,
  orderedIds: readonly string[]
): void {
  const update = database.prepare('UPDATE teams SET tpn = ? WHERE id = ?')
  const offset = 1_000_000

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(offset + index, orderedIds[index])
  }

  for (let index = 0; index < orderedIds.length; index += 1) {
    update.run(index + 1, orderedIds[index])
  }
}

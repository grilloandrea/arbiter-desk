import type { SqliteDatabase } from '../connection'
import { randomUUID } from 'node:crypto'
import type { AuditEntryView } from '../../../shared/domain'

export interface AuditEntry {
  readonly tournamentId: string
  readonly revision: number
  readonly action: string
  readonly entityType: string | null
  readonly entityId: string | null
  readonly payload: unknown
  readonly createdAt: string
}

interface AuditRow {
  readonly id: string
  readonly revision: number
  readonly action: string
  readonly entity_type: string | null
  readonly entity_id: string | null
  readonly payload_json: string
  readonly created_at: string
}

function parsePayload(payloadJson: unknown): unknown {
  if (typeof payloadJson !== 'string') {
    return null
  }

  try {
    return JSON.parse(payloadJson) as unknown
  } catch {
    return null
  }
}

export function countAuditEntries(database: SqliteDatabase, tournamentId: string): number {
  const row = database
    .prepare('SELECT COUNT(*) AS count FROM audit_log WHERE tournament_id = ?')
    .get(tournamentId) as { count: number } | undefined

  return Number(row?.count ?? 0)
}

export function listAuditEntries(
  database: SqliteDatabase,
  tournamentId: string,
  offset: number,
  limit: number
): AuditEntryView[] {
  const rows = database
    .prepare(
      `SELECT id, revision, action, entity_type, entity_id, payload_json, created_at
       FROM audit_log
       WHERE tournament_id = ?
       ORDER BY revision DESC, id DESC
       LIMIT ? OFFSET ?`
    )
    .all(tournamentId, limit, offset) as AuditRow[]

  return rows.map((row) => ({
    id: row.id,
    revision: row.revision,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    payload: parsePayload(row.payload_json),
    createdAt: row.created_at
  }))
}

export function appendAudit(database: SqliteDatabase, entry: AuditEntry): void {
  database
    .prepare(
      `INSERT INTO audit_log (
        id, tournament_id, revision, action, entity_type, entity_id, payload_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      randomUUID(),
      entry.tournamentId,
      entry.revision,
      entry.action,
      entry.entityType,
      entry.entityId,
      JSON.stringify(entry.payload ?? {}),
      entry.createdAt
    )
}

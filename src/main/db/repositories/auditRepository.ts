import type { SqliteDatabase } from '../connection'
import { randomUUID } from 'node:crypto'

export interface AuditEntry {
  readonly tournamentId: string
  readonly revision: number
  readonly action: string
  readonly entityType: string | null
  readonly entityId: string | null
  readonly payload: unknown
  readonly createdAt: string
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

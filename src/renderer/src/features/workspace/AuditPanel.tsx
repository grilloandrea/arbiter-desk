import { ChevronLeft, ChevronRight, History, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AUDIT_DEFAULT_LIMIT,
  type AuditEntryView
} from '@shared/domain'
import { formatDate, unwrap } from '../../lib/format'
import { auditActionLabel, auditEntityLabel } from '../../lib/labels'
import { Badge, Button, EmptyState, Panel, SectionTitle } from '../../components/ui'
import { ErrorAlert, TechnicalDetails, TechnicalRow } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'

const PAGE_SIZE = AUDIT_DEFAULT_LIMIT

function formatPayload(payload: unknown): string {
  try {
    return JSON.stringify(payload, null, 2) ?? '—'
  } catch {
    return '—'
  }
}

export function AuditPanel(): JSX.Element {
  const { snapshot } = useWorkspace()
  const [entries, setEntries] = useState<readonly AuditEntryView[]>([])
  const [total, setTotal] = useState(0)
  const [offset, setOffset] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const requestRef = useRef(0)

  const load = useCallback(async (requestedOffset: number): Promise<void> => {
    const requestId = ++requestRef.current
    setLoading(true)
    setError(null)

    try {
      const result = unwrap(
        await window.arbiterDesk.audit.list({
          offset: requestedOffset,
          limit: PAGE_SIZE
        })
      )

      if (requestId !== requestRef.current) {
        return
      }

      if (result.entries.length === 0 && result.total > 0 && requestedOffset > 0) {
        const lastOffset = Math.floor((result.total - 1) / PAGE_SIZE) * PAGE_SIZE

        if (lastOffset !== requestedOffset) {
          setOffset(lastOffset)
          return
        }
      }

      setEntries(result.entries)
      setTotal(result.total)
    } catch (loadError) {
      if (requestId === requestRef.current) {
        setError(loadError)
      }
    } finally {
      if (requestId === requestRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void load(offset)
  }, [load, offset, snapshot.tournament.revision])

  const from = total === 0 ? 0 : offset + 1
  const to = Math.min(offset + PAGE_SIZE, total)

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Attività"
          description="Registro delle operazioni eseguite su questo torneo."
          action={
            <Button variant="ghost" onClick={() => void load(offset)} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              Aggiorna
            </Button>
          }
        />

        {error === null ? null : <ErrorAlert error={error} className="mt-4" />}

        <div className="mt-4">
          {error !== null && entries.length === 0 ? null : loading && entries.length === 0 ? (
            <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/5 bg-white/[0.02] px-6 py-12 text-xs text-slate-500">
              <RefreshCw size={16} className="animate-spin" />
              Caricamento attività…
            </div>
          ) : entries.length === 0 ? (
            <EmptyState
              icon={<History size={30} strokeWidth={1.5} />}
              title="Nessuna attività"
              body="Le operazioni eseguite sul torneo compariranno qui."
            />
          ) : (
            <div className="grid gap-3">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-white/5 bg-surface-950/40 px-4 py-3.5"
                >
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/5 bg-white/[0.03]">
                      <History size={16} className="text-sky-300" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-slate-100">
                          {auditActionLabel(entry.action)}
                        </p>
                        <Badge>Revisione {entry.revision}</Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {auditEntityLabel(entry, snapshot)} · {formatDate(entry.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5">
                    <TechnicalDetails summary="Dettagli tecnici">
                      <TechnicalRow label="ID voce" value={entry.id} />
                      <TechnicalRow label="ID entità" value={entry.entityId ?? '—'} />
                      <TechnicalRow label="Tipo entità" value={entry.entityType ?? '—'} />
                      <TechnicalRow label="Azione" value={entry.action} />
                      <div className="pt-1">
                        <p className="text-slate-500">Payload</p>
                        <pre className="mt-1 overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-black/20 p-2 text-[10px] leading-4 text-slate-400">
                          {formatPayload(entry.payload)}
                        </pre>
                      </div>
                    </TechnicalDetails>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {total > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4">
            <p className="text-[11px] text-slate-500">
              {from}–{to} di {total}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                disabled={loading || offset === 0}
              >
                <ChevronLeft size={14} />
                Precedente
              </Button>
              <Button
                variant="ghost"
                onClick={() => setOffset(offset + PAGE_SIZE)}
                disabled={loading || offset + PAGE_SIZE >= total}
              >
                Successiva
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  )
}

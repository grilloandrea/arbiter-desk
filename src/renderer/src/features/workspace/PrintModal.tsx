import { useEffect, useState } from 'react'
import type { PrintDocumentKind, PrintFilter } from '@shared/print'
import { PRINT_DOCUMENT_LABELS } from '@shared/print'
import { errorMessage, formatBytes, unwrap } from '../../lib/format'
import { roundStatusLabel } from '../../lib/labels'
import { Button, Field, Modal, Select } from '../../components/ui'
import { ErrorAlert } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'
import { FilterControls, filterAllowed } from './FilterControls'

const DOCUMENT_OPTIONS: readonly {
  kind: PrintDocumentKind
  description: string
  usesRound: boolean
  entity: 'PLAYER' | 'TEAM' | 'NONE'
}[] = [
  {
    kind: 'ROSTER',
    description: 'Iscritti con TPN, Elo, squadra e categoria.',
    usesRound: false,
    entity: 'PLAYER'
  },
  {
    kind: 'PAIRINGS',
    description: 'Tavoli e colori del turno scelto.',
    usesRound: true,
    entity: 'NONE'
  },
  {
    kind: 'SCORESHEETS',
    description: 'Segnapunti da ritagliare, con spazi vuoti.',
    usesRound: true,
    entity: 'NONE'
  },
  {
    kind: 'STANDINGS',
    description: 'Posizioni, punteggi e spareggi.',
    usesRound: false,
    entity: 'PLAYER'
  },
  {
    kind: 'CROSSTABLE',
    description: 'Incontri incrociati, anche con doppio girone.',
    usesRound: false,
    entity: 'NONE'
  }
]

export function PrintModal({ onClose }: { onClose: () => void }): JSX.Element {
  const { snapshot, notify } = useWorkspace()
  const lastRound = snapshot.rounds[snapshot.rounds.length - 1]?.roundNumber ?? null
  const [kind, setKind] = useState<PrintDocumentKind>('ROSTER')
  const [roundNumber, setRoundNumber] = useState<number | null>(lastRound)
  const [filter, setFilter] = useState<PrintFilter>({ kind: 'ALL' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const selected = DOCUMENT_OPTIONS.find((option) => option.kind === kind) ?? DOCUMENT_OPTIONS[0]
  const entityKind: 'PLAYER' | 'TEAM' =
    selected.entity === 'TEAM'
      ? 'TEAM'
      : selected.kind === 'STANDINGS' && snapshot.tournament.mode === 'TEAM'
        ? 'TEAM'
        : 'PLAYER'
  const filterVisible = selected.entity !== 'NONE'

  useEffect(() => {
    if (!filterAllowed(filter, entityKind)) {
      setFilter({ kind: 'ALL' })
    }
  }, [entityKind, filter])

  const exportPdf = async (): Promise<void> => {
    setBusy(true)
    setError(null)

    try {
      const result = unwrap(
        await window.arbiterDesk.print.exportPdf({
          kind,
          ...(selected.usesRound ? { roundNumber } : {}),
          ...(filterVisible ? { filter } : {})
        })
      )

      if (result === null) {
        notify('Esportazione annullata.')
      } else {
        notify(`PDF salvato (${formatBytes(result.bytes)}).`)
      }
    } catch (exportError) {
      const message = errorMessage(exportError)
      setError(exportError)
      notify(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title="Stampe e PDF" onClose={onClose} wide>
      <ErrorAlert error={error} className="mb-4" />

      <div className="grid gap-2">
        {DOCUMENT_OPTIONS.map((option) => {
          const active = option.kind === kind
          return (
            <button
              key={option.kind}
              type="button"
              onClick={() => setKind(option.kind)}
              className={`rounded-xl border px-4 py-3 text-left transition ${
                active
                  ? 'border-emerald-400/40 bg-emerald-400/10'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">
                  {PRINT_DOCUMENT_LABELS[option.kind]}
                </span>
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                  {option.kind === 'CROSSTABLE'
                    ? 'A4 orizzontale'
                    : option.kind === 'SCORESHEETS'
                      ? 'A4 da ritagliare'
                      : 'A4 verticale'}
                </span>
              </span>
              <span className="mt-1 block text-[11px] leading-5 text-slate-500">
                {option.description}
              </span>
            </button>
          )
        })}
      </div>

      <div className="mt-5 grid gap-4">
        {selected.usesRound ? (
          <Field
            label="Turno"
            hint={
              snapshot.rounds.length === 0
                ? 'Genera prima un turno.'
                : undefined
            }
          >
            <Select
              value={roundNumber === null ? '' : String(roundNumber)}
              onChange={(event) =>
                setRoundNumber(
                  event.target.value === '' ? null : Number(event.target.value)
                )
              }
              disabled={busy || snapshot.rounds.length === 0}
            >
              <option value="">Automatico (ultimo turno)</option>
              {snapshot.rounds.map((round) => (
                <option key={round.id} value={round.roundNumber}>
                  Turno {round.roundNumber} · {roundStatusLabel(round.status)} · {round.matchCount} tavoli
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {filterVisible ? (
          <div className="grid gap-2">
            <span className="text-[11px] font-medium text-slate-400">Filtro documento</span>
            <FilterControls
              filter={filter}
              onChange={setFilter}
              entityKind={entityKind}
              referenceYear={snapshot.tournament.categoryReferenceYear}
            />
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-white/5 pt-4">
        <Button
          variant="primary"
          onClick={() => void exportPdf()}
          disabled={busy || (selected.usesRound && snapshot.rounds.length === 0)}
        >
          {busy ? 'Generazione PDF…' : 'Esporta PDF…'}
        </Button>
      </div>
    </Modal>
  )
}

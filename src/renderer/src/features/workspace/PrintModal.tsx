import { useEffect, useMemo, useState } from 'react'
import type { PrintDocumentKind, PrintFilter } from '@shared/print'
import { PRINT_DOCUMENT_LABELS } from '@shared/print'
import { errorMessage, formatBytes, unwrap } from '../../lib/format'
import { Button, Field, Modal, Select } from '../../components/ui'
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
    description:
      'TPN, nome, titolo/categoria, federazione, Elo, squadra/club e fascia di età.',
    usesRound: false,
    entity: 'PLAYER'
  },
  {
    kind: 'PAIRINGS',
    description:
      'Tavolo, Bianco/Nero oppure Casa/Ospite; per le squadre tutte le scacchiere.',
    usesRound: true,
    entity: 'NONE'
  },
  {
    kind: 'SCORESHEETS',
    description:
      'Card ritagliabili con torneo, turno, tavolo, partecipanti, spazi risultato vuoti e linee di taglio.',
    usesRound: true,
    entity: 'NONE'
  },
  {
    kind: 'STANDINGS',
    description:
      'Posizione, punteggio primario e colonne di tutti gli spareggi configurati. I filtri mantengono la posizione assoluta.',
    usesRound: false,
    entity: 'PLAYER'
  },
  {
    kind: 'CROSSTABLE',
    description:
      'Tabellone individuale o squadre in landscape, doppio girone, colori e turno quando disponibili.',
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
  const [error, setError] = useState<string | null>(null)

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

  const filterDescription = useMemo(() => {
    if (!filterVisible) {
      return null
    }

    if (entityKind === 'TEAM') {
      return 'Filtro Elo medio di squadra. La classifica ufficiale non cambia.'
    }

    return 'Filtri Femminile, Under, Over e fasce Elo: non cambiano il ranking ufficiale e mantengono visibile la posizione assoluta.'
  }, [entityKind, filterVisible])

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
        notify('Esportazione PDF annullata.')
      } else {
        notify(
          `PDF ${PRINT_DOCUMENT_LABELS[result.kind]} salvato (${formatBytes(result.bytes)}): ${result.filePath}`
        )
      }
    } catch (exportError) {
      const message = errorMessage(exportError)
      setError(message)
      notify(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Stampe e PDF"
      description="Documenti A4 generati in locale con modello immutabile: gli aggiornamenti del torneo non modificano un PDF in corso."
      onClose={onClose}
      wide
    >
      {error === null ? null : (
        <p
          role="alert"
          className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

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
                    ? 'A4 landscape'
                    : option.kind === 'SCORESHEETS'
                      ? 'A4 ritagliabile'
                      : 'A4 portrait'}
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
                ? 'Genera prima un turno dalla scheda Turni.'
                : 'Il documento mostra il turno selezionato al momento dell’esportazione.'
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
                  Turno {round.roundNumber} · {round.status} · {round.matchCount} tavoli
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {filterVisible ? (
          <div className="grid gap-2">
            <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
              Filtro documento
            </span>
            <FilterControls
              filter={filter}
              onChange={setFilter}
              entityKind={entityKind}
              referenceYear={snapshot.tournament.categoryReferenceYear}
            />
            <p className="text-[10px] leading-4 text-slate-600">{filterDescription}</p>
          </div>
        ) : null}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4">
        <p className="max-w-md text-[10px] leading-4 text-slate-500">
          Salvataggio tramite dialogo nativo con file temporaneo e rename atomico.
          {snapshot.tournament.mode === 'TEAM' && selected.kind === 'ROSTER'
            ? ' Lista Iscritti: rose delle squadre con TPN squadra e ordine scacchiera.'
            : ''}
        </p>
        <Button
          variant="primary"
          onClick={() => void exportPdf()}
          disabled={
            busy ||
            (selected.usesRound && snapshot.rounds.length === 0)
          }
        >
          {busy ? 'Generazione PDF…' : 'Esporta PDF…'}
        </Button>
      </div>
    </Modal>
  )
}

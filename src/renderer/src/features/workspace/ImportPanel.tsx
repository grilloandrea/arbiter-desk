import { FileSpreadsheet, FileUp, RefreshCw, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import type {
  DuplicateStrategy,
  ImportAnalysis,
  ImportField,
  ImportMapping,
  ImportReport
} from '@shared/domain'
import { errorMessage, unwrap } from '../../lib/format'
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Panel,
  SectionTitle,
  Select
} from '../../components/ui'
import { useWorkspace } from './workspaceContext'

const FIELD_LABELS: Readonly<Record<ImportField, string>> = {
  firstName: 'Nome',
  lastName: 'Cognome',
  teamName: 'Squadra',
  club: 'Circolo / società',
  tpn: 'TPN',
  rosterOrder: 'Ordine roster',
  titleCategory: 'Titolo',
  gender: 'Sesso',
  birthYear: 'Anno di nascita',
  eloFide: 'Elo FIDE',
  eloFsi: 'Elo FSI',
  federation: 'Federazione',
  fideId: 'FIDE ID',
  isActive: 'Attivo'
}

const FIELDS = Object.keys(FIELD_LABELS) as ImportField[]

export function ImportPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [analysis, setAnalysis] = useState<ImportAnalysis | null>(null)
  const [mapping, setMapping] = useState<ImportMapping | null>(null)
  const [strategy, setStrategy] = useState<DuplicateStrategy>('SKIP')
  const [report, setReport] = useState<ImportReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const teamMode = snapshot.tournament.mode === 'TEAM'

  const analyze = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setReport(null)

    try {
      const next = unwrap(await window.arbiterDesk.imports.analyze())

      if (next !== null) {
        setAnalysis(next)
        setMapping(next.suggestedMapping)
      }
    } catch (analyzeError) {
      setError(errorMessage(analyzeError))
    } finally {
      setBusy(false)
    }
  }

  const commit = async (): Promise<void> => {
    if (analysis === null || mapping === null) {
      return
    }

    if (mapping.firstName === null || mapping.lastName === null) {
      setError('Mappa almeno Nome e Cognome prima di importare.')
      return
    }

    if (teamMode && mapping.teamName === null) {
      setError('Nei tornei a squadre è obbligatoria la mappatura della colonna Squadra.')
      return
    }

    setBusy(true)
    setError(null)

    try {
      const result = unwrap(
        await window.arbiterDesk.imports.commit({
          token: analysis.token,
          mapping,
          strategy
        })
      )
      setReport(result)
      await refresh()
      notify(
        `Import completato: ${result.imported} nuovi, ${result.updated} aggiornati, ${result.skipped} ignorati.`
      )
    } catch (commitError) {
      setError(errorMessage(commitError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Import iscritti da CSV o XLSX"
          description="Il file viene letto solo come valori: nessuna macro o formula viene eseguita. L’import è transazionale e viene preceduto da uno snapshot."
          action={
            <div className="flex items-center gap-2">
              <Button variant="primary" onClick={() => void analyze()} disabled={busy}>
                <FileUp size={14} />
                {analysis === null ? 'Scegli file' : 'Cambia file'}
              </Button>
              {analysis === null ? null : (
                <Button variant="ghost" onClick={() => void analyze()} disabled={busy}>
                  <RefreshCw size={14} />
                  Rileggi
                </Button>
              )}
            </div>
          }
        />

        {analysis === null ? (
          <div className="mt-5">
            <EmptyState
              icon={<FileSpreadsheet size={30} strokeWidth={1.5} />}
              title="Nessun file analizzato"
              body="Seleziona un CSV, XLSX o XLS. Vedrai header, anteprima, mappatura automatica delle colonne italiane/inglesi e report errori per riga."
              action={
                <Button variant="primary" onClick={() => void analyze()} disabled={busy}>
                  <FileUp size={14} />
                  Scegli file
                </Button>
              }
            />
          </div>
        ) : (
          <div className="mt-5 grid gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">{analysis.fileType}</Badge>
              <Badge>{analysis.fileName}</Badge>
              {analysis.sheetName === null ? null : <Badge>{analysis.sheetName}</Badge>}
              <Badge>{analysis.totalRows} righe</Badge>
              {analysis.warnings.length === 0 ? null : (
                <Badge tone="amber">{analysis.warnings.length} avvisi file</Badge>
              )}
            </div>

            {analysis.warnings.length > 0 ? (
              <div className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-xs leading-5 text-amber-100">
                {analysis.warnings.map((warning) => (
                  <p key={warning}>{warning}</p>
                ))}
              </div>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Mappatura colonne</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Le colonne sono indicizzate da 0. “—” significa non importare il campo.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {FIELDS.map((field) => {
                    if (field === 'teamName' && !teamMode) {
                      return null
                    }

                    if (field === 'rosterOrder' && !teamMode) {
                      return null
                    }

                    if (field === 'tpn' && teamMode) {
                      return null
                    }

                    return (
                      <Field key={field} label={FIELD_LABELS[field]}>
                        <Select
                          value={mapping?.[field] ?? ''}
                          onChange={(event) => {
                            if (mapping === null) return
                            setMapping({
                              ...mapping,
                              [field]:
                                event.target.value === ''
                                  ? null
                                  : Number(event.target.value)
                            })
                          }}
                        >
                          <option value="">—</option>
                          {analysis.headers.map((header, index) => (
                            <option key={`${header}-${index}`} value={index}>
                              {index}: {header}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    )
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100">Anteprima</h3>
                <div className="mt-4 max-h-80 overflow-auto rounded-xl border border-white/5">
                  <table className="w-full min-w-[600px] border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-surface-900/95 text-[9px] uppercase tracking-[0.1em] text-slate-500">
                      <tr>
                        {analysis.headers.map((header, index) => (
                          <th key={`${header}-${index}`} className="px-2.5 py-2">
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {analysis.sampleRows.slice(0, 12).map((row, rowIndex) => (
                        <tr key={rowIndex} className="bg-surface-950/20">
                          {analysis.headers.map((_header, columnIndex) => (
                            <td key={columnIndex} className="max-w-40 truncate px-2.5 py-2 text-slate-400">
                              {row[columnIndex] ?? ''}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="grid gap-4 rounded-2xl border border-white/5 bg-surface-950/40 p-4 sm:grid-cols-[1fr_auto] sm:items-end">
              <Field
                label="Strategia duplicati"
                hint="SKIP ignora, UPDATE aggiorna il record esistente, CREATE inserisce una nuova riga."
              >
                <Select
                  value={strategy}
                  onChange={(event) => setStrategy(event.target.value as DuplicateStrategy)}
                >
                  <option value="SKIP">Skip — ignora i duplicati</option>
                  <option value="UPDATE">Update — aggiorna i duplicati</option>
                  <option value="CREATE">Create — crea sempre</option>
                </Select>
              </Field>
              <Button variant="primary" onClick={() => void commit()} disabled={busy}>
                {busy ? 'Importazione…' : 'Importa in modo transazionale'}
              </Button>
            </div>
          </div>
        )}

        {error === null ? null : (
          <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
            {error}
          </p>
        )}
      </Panel>

      {report === null ? null : (
        <Panel className="p-6">
          <SectionTitle
            title="Report import"
            description="I conteggi riflettono l’unico commit applicato. Gli errori per riga sono rimasti fuori dalla transazione."
          />
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            {[
              ['Importati', report.imported],
              ['Aggiornati', report.updated],
              ['Ignorati', report.skipped],
              ['Squadre create', report.teamsCreated]
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-white/5 bg-surface-950/45 px-4 py-3"
              >
                <p className="text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</p>
                <p className="numeric mt-1 text-lg text-slate-100">{value}</p>
              </div>
            ))}
          </div>

          {report.errors.length === 0 ? (
            <p className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-xs text-emerald-200">
              Nessun errore di riga.
            </p>
          ) : (
            <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-200">
                <TriangleAlert size={15} />
                {report.errors.length} righe non importate
              </div>
              <ul className="mt-3 grid max-h-56 gap-1 overflow-auto text-[11px] leading-5 text-amber-100/80">
                {report.errors.map((rowError) => (
                  <li key={`${rowError.rowNumber}-${rowError.message}`}>
                    Riga {rowError.rowNumber}: {rowError.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}
    </div>
  )
}

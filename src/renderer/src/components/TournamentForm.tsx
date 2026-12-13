import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type {
  InitialColor,
  InitialRankingRule,
  PairingSystem,
  ScoringGame,
  ScoringMatch,
  TieBreakCode,
  TournamentMode,
  TournamentSettingsInput
} from '@shared/domain'
import { tieBreakLabel } from '../lib/format'
import { Button, Checkbox, Field, Input, Panel, Select } from './ui'

const ALL_TIE_BREAKS: readonly TieBreakCode[] = [
  'BH-C1',
  'BH',
  'SB',
  'GP',
  'DE',
  'WIN',
  'BWG'
]

export function defaultSettings(): TournamentSettingsInput {
  return {
    name: 'Nuovo torneo',
    mode: 'INDIVIDUAL',
    pairingSystem: 'SWISS',
    roundRobinCycles: 1,
    totalRounds: 7,
    boardsPerTeam: 4,
    enforceBoardOrder: true,
    scoringGame: '1-0.5-0',
    scoringMatch: '2-1-0',
    initialRankingRule: 'FIDE_FSI',
    initialSeed: null,
    initialColor: 'W',
    tieBreaks: ['BH-C1', 'BH', 'SB', 'DE', 'WIN', 'BWG'],
    byePointsMode: 0,
    categoryReferenceYear: null
  }
}

function settingsFromInitial(initial?: TournamentSettingsInput): TournamentSettingsInput {
  return initial === undefined ? defaultSettings() : { ...initial, tieBreaks: [...initial.tieBreaks] }
}

export function TournamentForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel
}: {
  initial?: TournamentSettingsInput
  submitLabel: string
  onSubmit: (settings: TournamentSettingsInput) => Promise<void>
  onCancel: () => void
}): JSX.Element {
  const [values, setValues] = useState<TournamentSettingsInput>(settingsFromInitial(initial))
  const [submitting, setSubmitting] = useState(false)
  const [addTieBreak, setAddTieBreak] = useState<TieBreakCode | ''>('')
  const [error, setError] = useState<string | null>(null)

  const update = <K extends keyof TournamentSettingsInput>(
    key: K,
    value: TournamentSettingsInput[K]
  ): void => setValues((current) => ({ ...current, [key]: value }))

  const moveTieBreak = (index: number, direction: -1 | 1): void => {
    const next = [...values.tieBreaks]
    const target = index + direction

    if (target < 0 || target >= next.length) {
      return
    }

    const temporary = next[index]
    next[index] = next[target]
    next[target] = temporary
    update('tieBreaks', next)
  }

  const submit = async (): Promise<void> => {
    setSubmitting(true)
    setError(null)

    try {
      await onSubmit({
        ...values,
        name: values.name.trim(),
        initialSeed:
          values.initialRankingRule === 'RANDOM' && values.initialSeed?.trim() !== ''
            ? values.initialSeed
            : null
      })
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Errore sconosciuto')
    } finally {
      setSubmitting(false)
    }
  }

  const remainingTieBreaks = ALL_TIE_BREAKS.filter(
    (code) => !values.tieBreaks.includes(code)
  )

  return (
    <form
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Panel className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome torneo">
            <Input
              value={values.name}
              onChange={(event) => update('name', event.target.value)}
              placeholder="Es. Campionato Provinciale 2026"
              required
            />
          </Field>
          <Field label="Modalità">
            <Select
              value={values.mode}
              onChange={(event) => update('mode', event.target.value as TournamentMode)}
            >
              <option value="INDIVIDUAL">Individuale</option>
              <option value="TEAM">Squadre</option>
            </Select>
          </Field>
          <Field label="Sistema di abbinamento">
            <Select
              value={values.pairingSystem}
              onChange={(event) =>
                update('pairingSystem', event.target.value as PairingSystem)
              }
            >
              <option value="SWISS">Svizzero</option>
              <option value="ROUND_ROBIN">Girone all’italiana</option>
            </Select>
          </Field>
          <Field label={values.pairingSystem === 'SWISS' ? 'Numero turni' : 'Turni totali'}>
            <Input
              type="number"
              min={1}
              value={values.totalRounds}
              onChange={(event) => update('totalRounds', Number(event.target.value))}
            />
          </Field>
          {values.pairingSystem === 'ROUND_ROBIN' ? (
            <Field label="Cicli del girone">
              <Select
                value={values.roundRobinCycles}
                onChange={(event) =>
                  update('roundRobinCycles', Number(event.target.value) === 2 ? 2 : 1)
                }
              >
                <option value={1}>Singolo</option>
                <option value={2}>Doppio</option>
              </Select>
            </Field>
          ) : null}
          <Field label="Scacchiere per squadra" hint="Nessun limite massimo; applicabile ai tornei a squadre.">
            <Input
              type="number"
              min={1}
              value={values.boardsPerTeam}
              onChange={(event) => update('boardsPerTeam', Number(event.target.value))}
            />
          </Field>
          <Field label="Colore iniziale">
            <Select
              value={values.initialColor}
              onChange={(event) => update('initialColor', event.target.value as InitialColor)}
            >
              <option value="W">Bianco al tavolo 1</option>
              <option value="B">Nero al tavolo 1</option>
            </Select>
          </Field>
          <Field label="Ordinamento iniziale">
            <Select
              value={values.initialRankingRule}
              onChange={(event) =>
                update('initialRankingRule', event.target.value as InitialRankingRule)
              }
            >
              <option value="FIDE_FSI">FIDE, poi FSI</option>
              <option value="FSI_FIDE">FSI, poi FIDE</option>
              <option value="FIDE_FIRST">Accreditati FIDE prima</option>
              <option value="MANUAL">Manuale</option>
              <option value="RANDOM">Sorteggio con seed</option>
            </Select>
          </Field>
          {values.initialRankingRule === 'RANDOM' ? (
            <Field label="Seed sorteggio" hint="Salvato nel torneo per riprodurre l’ordine.">
              <Input
                value={values.initialSeed ?? ''}
                onChange={(event) => update('initialSeed', event.target.value)}
                placeholder="es. 2026-provinciale"
              />
            </Field>
          ) : null}
          <Field label="Punteggio partita">
            <Select
              value={values.scoringGame}
              onChange={(event) => update('scoringGame', event.target.value as ScoringGame)}
            >
              <option value="1-0.5-0">1 - 0.5 - 0</option>
              <option value="3-1-0">3 - 1 - 0</option>
            </Select>
          </Field>
          <Field label="Punteggio match (squadre)">
            <Select
              value={values.scoringMatch}
              onChange={(event) => update('scoringMatch', event.target.value as ScoringMatch)}
            >
              <option value="2-1-0">2 - 1 - 0</option>
              <option value="3-1-0">3 - 1 - 0</option>
            </Select>
          </Field>
          <Field label="Bye richiesto">
            <Select
              value={String(values.byePointsMode)}
              onChange={(event) =>
                update('byePointsMode', event.target.value === '0.5' ? 0.5 : 0)
              }
            >
              <option value="0">0 punti</option>
              <option value="0.5">0.5 punti</option>
            </Select>
          </Field>
          <Field label="Anno di riferimento categorie" hint="Facoltativo; usato dai filtri Under/Over.">
            <Input
              type="number"
              min={1900}
              max={2100}
              value={values.categoryReferenceYear ?? ''}
              onChange={(event) =>
                update(
                  'categoryReferenceYear',
                  event.target.value === '' ? null : Number(event.target.value)
                )
              }
            />
          </Field>
        </div>

        <div className="mt-4">
          <Checkbox
            checked={values.enforceBoardOrder}
            onChange={(checked) => update('enforceBoardOrder', checked)}
            label="Mantieni l’ordine di formazione"
            hint="Le riserve entrano rispettando l’ordine del roster."
          />
        </div>
      </Panel>

      <Panel className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Spareggi in ordine</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              I criteri vengono applicati solo ai gruppi ancora pari. GP è specifico per i
              tornei a squadre.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={addTieBreak}
              onChange={(event) => setAddTieBreak(event.target.value as TieBreakCode | '')}
              className="w-48"
            >
              <option value="">Aggiungi spareggio…</option>
              {remainingTieBreaks.map((code) => (
                <option key={code} value={code}>
                  {tieBreakLabel(code)}
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              disabled={addTieBreak === ''}
              onClick={() => {
                if (addTieBreak !== '' && !values.tieBreaks.includes(addTieBreak)) {
                  update('tieBreaks', [...values.tieBreaks, addTieBreak])
                  setAddTieBreak('')
                }
              }}
            >
              <Plus size={14} />
              Aggiungi
            </Button>
          </div>
        </div>

        <ol className="mt-4 grid gap-2">
          {values.tieBreaks.length === 0 ? (
            <li className="rounded-xl border border-dashed border-white/10 px-4 py-3 text-xs text-slate-500">
              Nessuno spareggio configurato: i pari merito resteranno ex aequo.
            </li>
          ) : (
            values.tieBreaks.map((code, index) => (
              <li
                key={code}
                className="flex items-center gap-2 rounded-xl border border-white/5 bg-surface-950/50 px-3 py-2"
              >
                <span className="numeric grid h-6 w-6 place-items-center rounded-lg bg-white/[0.05] text-[10px] text-slate-400">
                  {index + 1}
                </span>
                <span className="flex-1 text-xs font-medium text-slate-200">
                  {tieBreakLabel(code)}
                </span>
                <Button
                  variant="ghost"
                  className="px-2 py-1"
                  onClick={() => moveTieBreak(index, -1)}
                  disabled={index === 0}
                  aria-label="Sposta su"
                >
                  <ArrowUp size={13} />
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1"
                  onClick={() => moveTieBreak(index, 1)}
                  disabled={index === values.tieBreaks.length - 1}
                  aria-label="Sposta giù"
                >
                  <ArrowDown size={13} />
                </Button>
                <Button
                  variant="ghost"
                  className="px-2 py-1 text-rose-300 hover:text-rose-200"
                  onClick={() =>
                    update(
                      'tieBreaks',
                      values.tieBreaks.filter((entry) => entry !== code)
                    )
                  }
                  aria-label="Rimuovi spareggio"
                >
                  <Trash2 size={13} />
                </Button>
              </li>
            ))
          )}
        </ol>
      </Panel>

      {values.pairingSystem === 'ROUND_ROBIN' && values.tieBreaks.some((code) => code === 'BH' || code === 'BH-C1') ? (
        <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-xs leading-5 text-amber-200">
          Buchholz non è consigliato nei gironi all’italiana. Il motore lo applicherà comunque
          con un warning.
        </p>
      ) : null}

      {error === null ? null : (
        <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onCancel} disabled={submitting}>
          Annulla
        </Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Salvataggio…' : submitLabel}
        </Button>
      </div>
    </form>
  )
}

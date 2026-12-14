import type { PrintFilter } from '@shared/print'
import {
  QUICK_ELO_BANDS,
  QUICK_OVER_LIMITS,
  QUICK_UNDER_LIMITS
} from '@shared/print'
import { Field, Input, Select } from '../../components/ui'

export function filterAllowed(
  filter: PrintFilter,
  entityKind: 'PLAYER' | 'TEAM'
): boolean {
  if (entityKind === 'PLAYER') {
    return true
  }

  return filter.kind === 'ALL' || filter.kind === 'ELO_BAND'
}

export function FilterControls({
  filter,
  onChange,
  entityKind,
  referenceYear,
  compact = false
}: {
  filter: PrintFilter
  onChange: (filter: PrintFilter) => void
  entityKind: 'PLAYER' | 'TEAM'
  referenceYear: number | null
  compact?: boolean
}): JSX.Element {
  const setKind = (kind: PrintFilter['kind']): void => {
    if (kind === 'ALL') {
      onChange({ kind: 'ALL' })
    } else if (kind === 'FEMALE') {
      onChange({ kind: 'FEMALE' })
    } else if (kind === 'UNDER') {
      onChange({ kind: 'UNDER', ageLimit: 18 })
    } else if (kind === 'OVER') {
      onChange({ kind: 'OVER', ageLimit: 50 })
    } else {
      onChange({ kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 })
    }
  }

  const updateEloBound = (
    bound: 'eloMin' | 'eloMax',
    raw: string
  ): void => {
    const parsed = raw.trim() === '' ? null : Number(raw)
    const value =
      parsed !== null && Number.isFinite(parsed)
        ? Math.max(0, Math.min(4000, Math.round(parsed)))
        : null
    let eloMin = filter.eloMin ?? null
    let eloMax = filter.eloMax ?? null

    if (bound === 'eloMin') {
      eloMin = value
      if (eloMin !== null && eloMax !== null && eloMin > eloMax) {
        eloMax = eloMin
      }
    } else {
      eloMax = value
      if (eloMin !== null && eloMax !== null && eloMax < eloMin) {
        eloMin = eloMax
      }
    }

    onChange({ kind: 'ELO_BAND', eloMin, eloMax })
  }

  const ageMissing = filter.kind === 'UNDER' || filter.kind === 'OVER'

  return (
    <div className={`grid gap-3 ${compact ? '' : 'rounded-xl border border-white/5 bg-white/[0.02] p-3'}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Filtro rapido">
          <Select
            value={filter.kind}
            onChange={(event) => setKind(event.target.value as PrintFilter['kind'])}
          >
            <option value="ALL">Tutti</option>
            {entityKind === 'PLAYER' ? <option value="FEMALE">Femminile</option> : null}
            {entityKind === 'PLAYER' ? <option value="UNDER">Under</option> : null}
            {entityKind === 'PLAYER' ? <option value="OVER">Over</option> : null}
            <option value="ELO_BAND">Fascia Elo</option>
          </Select>
        </Field>

        {filter.kind === 'UNDER' ? (
          <Field label="Limite Under">
            <Select
              value={String(filter.ageLimit ?? 18)}
              onChange={(event) =>
                onChange({ kind: 'UNDER', ageLimit: Number(event.target.value) })
              }
            >
              {QUICK_UNDER_LIMITS.map((limit) => (
                <option key={limit} value={limit}>
                  Under {limit}
                </option>
              ))}
              {filter.ageLimit !== undefined &&
              !QUICK_UNDER_LIMITS.includes(filter.ageLimit) ? (
                <option value={filter.ageLimit}>Under {filter.ageLimit}</option>
              ) : null}
            </Select>
          </Field>
        ) : null}

        {filter.kind === 'OVER' ? (
          <Field label="Limite Over">
            <Select
              value={String(filter.ageLimit ?? 50)}
              onChange={(event) =>
                onChange({ kind: 'OVER', ageLimit: Number(event.target.value) })
              }
            >
              {QUICK_OVER_LIMITS.map((limit) => (
                <option key={limit} value={limit}>
                  Over {limit}
                </option>
              ))}
              {filter.ageLimit !== undefined &&
              !QUICK_OVER_LIMITS.includes(filter.ageLimit) ? (
                <option value={filter.ageLimit}>Over {filter.ageLimit}</option>
              ) : null}
            </Select>
          </Field>
        ) : null}
      </div>

      {filter.kind === 'ELO_BAND' ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_ELO_BANDS.map((band) => {
              const active =
                (filter.eloMin ?? null) === band.eloMin &&
                (filter.eloMax ?? null) === band.eloMax
              return (
                <button
                  key={band.label}
                  type="button"
                  onClick={() =>
                    onChange({
                      kind: 'ELO_BAND',
                      eloMin: band.eloMin,
                      eloMax: band.eloMax
                    })
                  }
                  className={`rounded-lg border px-2.5 py-1 text-[10px] font-medium transition ${
                    active
                      ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {band.label}
                </button>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Elo minimo">
              <Input
                type="number"
                min={0}
                max={4000}
                value={filter.eloMin ?? ''}
                placeholder="nessuno"
                onChange={(event) => updateEloBound('eloMin', event.target.value)}
              />
            </Field>
            <Field label="Elo massimo">
              <Input
                type="number"
                min={0}
                max={4000}
                value={filter.eloMax ?? ''}
                placeholder="nessuno"
                onChange={(event) => updateEloBound('eloMax', event.target.value)}
              />
            </Field>
          </div>
        </div>
      ) : null}

      {entityKind === 'PLAYER' ? (
        <p className="text-[10px] leading-4 text-slate-500">
          Under/Over usano category_reference_year − birth_year: Under N include età ≤ N,
          Over N include età ≥ N. I filtri non cambiano la classifica ufficiale e
          mantengono visibile la posizione assoluta.
          {ageMissing && referenceYear === null ? (
            <span className="mt-1 block text-amber-300">
              Anno di riferimento categoria non impostato: il filtro selezionerà zero
              partecipanti finché non viene configurato.
            </span>
          ) : null}
        </p>
      ) : (
        <p className="text-[10px] leading-4 text-slate-500">
          Per le squadre è disponibile il filtro per Elo medio di squadra; i filtri
          anagrafici individuali non si applicano alla classifica a squadre.
        </p>
      )}
    </div>
  )
}

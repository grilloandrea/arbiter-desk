import { useEffect, useRef, useState } from 'react'
import type { IpcResponse } from '@shared/domain'
import type { PrintFilter } from '@shared/print'
import type { ProjectorAdminState, ProjectorUpdateInput } from '@shared/projector'
import { errorMessage, unwrap } from '../../lib/format'
import { roundStatusLabel } from '../../lib/labels'
import { Badge, Button, Checkbox, Field, Modal, Select } from '../../components/ui'
import { ErrorAlert } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'
import { FilterControls, filterAllowed } from './FilterControls'

function roundOptionLabel(roundNumber: number, status: string): string {
  return `Turno ${roundNumber} · ${roundStatusLabel(status as 'DRAFT' | 'PUBLISHED' | 'COMPLETED')}`
}

export function ProjectorModal({ onClose }: { onClose: () => void }): JSX.Element {
  const { snapshot, notify } = useWorkspace()
  const [adminState, setAdminState] = useState<ProjectorAdminState | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [speed, setSpeed] = useState(24)
  const speedRef = useRef(24)

  const load = async (): Promise<void> => {
    try {
      const next = unwrap(await window.arbiterDesk.projector.getAdminState())
      setAdminState(next)
      setSpeed(next.state.autoScrollSpeed)
      speedRef.current = next.state.autoScrollSpeed
      setError(null)
    } catch (loadError) {
      setError(loadError)
    }
  }

  useEffect(() => {
    void load()
    const unsubscribe = window.arbiterDesk.projector.onUpdated(() => {
      void load()
    })
    return unsubscribe
  }, [])

  const run = async (
    label: string,
    task: () => Promise<IpcResponse<ProjectorAdminState>>
  ): Promise<void> => {
    setBusy(label)

    try {
      const next = unwrap(await task())
      setAdminState(next)
      setSpeed(next.state.autoScrollSpeed)
      speedRef.current = next.state.autoScrollSpeed
      setError(null)
    } catch (runError) {
      const message = errorMessage(runError)
      setError(runError)
      notify(message, 'error')
    } finally {
      setBusy(null)
    }
  }

  const update = (label: string, input: ProjectorUpdateInput): Promise<void> =>
    run(label, () => window.arbiterDesk.projector.update(input))

  const state = adminState?.state ?? null
  const displayValue = state?.displayId === null || state?.displayId === undefined
    ? ''
    : String(state.displayId)
  const roundValue =
    state?.roundNumber === null || state?.roundNumber === undefined
      ? ''
      : String(state.roundNumber)
  const referenceYear = snapshot.tournament.categoryReferenceYear
  const teamStandings = snapshot.tournament.mode === 'TEAM'

  return (
    <Modal
      title="Proiettore"
      description="Finestra di sola lettura per il pubblico. I comandi restano in questa finestra."
      onClose={onClose}
      wide
    >
      <ErrorAlert error={error} className="mb-4" />

      {adminState === null || state === null ? (
        <p className="text-xs text-slate-500">Caricamento…</p>
      ) : (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge tone={adminState.open ? 'emerald' : 'neutral'}>
                {adminState.open ? 'Proiettore aperto' : 'Proiettore chiuso'}
              </Badge>
              <span className="text-[11px] text-slate-500">
                F11: schermo intero · Esc: esci
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {adminState.open ? (
                <Button
                  onClick={() => void run('close', () => window.arbiterDesk.projector.close())}
                  disabled={busy !== null}
                >
                  Chiudi proiettore
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => void run('open', () => window.arbiterDesk.projector.open())}
                  disabled={busy !== null}
                >
                  Apri proiettore
                </Button>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vista proiettata">
              <Select
                value={state.view}
                onChange={(event) =>
                  void update('view', {
                    view: event.target.value as 'PAIRINGS' | 'STANDINGS'
                  })
                }
                disabled={busy !== null}
              >
                <option value="PAIRINGS">Abbinamenti</option>
                <option value="STANDINGS">Classifica</option>
              </Select>
            </Field>

            <Field label="Turno">
              <Select
                value={roundValue}
                onChange={(event) =>
                  void update('round', {
                    roundNumber:
                      event.target.value === '' ? null : Number(event.target.value)
                  })
                }
                disabled={busy !== null}
              >
                <option value="">Automatico (ultimo turno)</option>
                {snapshot.rounds.map((round) => (
                  <option key={round.id} value={round.roundNumber}>
                    {roundOptionLabel(round.roundNumber, round.status)}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Schermo">
              <Select
                value={displayValue}
                onChange={(event) =>
                  void update('display', {
                    displayId:
                      event.target.value === '' ? null : Number(event.target.value)
                  })
                }
                disabled={busy !== null}
              >
                <option value="">Automatico (secondo schermo, se disponibile)</option>
                {adminState.displays.map((display) => (
                  <option key={display.id} value={display.id}>
                    {display.label} · {display.width}×{display.height}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Tema">
              <Select
                value={state.theme}
                onChange={(event) =>
                  void update('theme', {
                    theme: event.target.value as 'dark' | 'light'
                  })
                }
                disabled={busy !== null}
              >
                <option value="dark">Scuro</option>
                <option value="light">Chiaro</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Checkbox
              checked={state.fullscreen}
              onChange={(checked) => void update('fullscreen', { fullscreen: checked })}
              label="Schermo intero"
            />
            <Checkbox
              checked={state.autoScroll}
              onChange={(checked) => void update('autoScroll', { autoScroll: checked })}
              label="Scorrimento automatico"
              hint="Si interrompe quando interagisci con la finestra."
            />
          </div>

          {state.autoScroll ? (
            <div className="rounded-xl border border-white/5 bg-white/[0.02] p-3">
              <label className="grid gap-2">
                <span className="flex items-center justify-between text-[11px] font-medium text-slate-400">
                  <span>Velocità</span>
                  <span className="numeric text-slate-300">{speed}</span>
                </span>
                <input
                  type="range"
                  min={4}
                  max={200}
                  step={2}
                  value={speed}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    setSpeed(next)
                    speedRef.current = next
                  }}
                  onPointerUp={() =>
                    void update('speed', { autoScrollSpeed: speedRef.current })
                  }
                  onKeyUp={() =>
                    void update('speed', { autoScrollSpeed: speedRef.current })
                  }
                  onBlur={() => {
                    if (speedRef.current !== state.autoScrollSpeed) {
                      void update('speed', { autoScrollSpeed: speedRef.current })
                    }
                  }}
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>
          ) : null}

          {state.view === 'STANDINGS' ? (
            <div className="grid gap-2">
              <span className="text-[11px] font-medium text-slate-400">
                Filtro classifica
              </span>
              <FilterControls
                filter={state.filter}
                entityKind={teamStandings ? 'TEAM' : 'PLAYER'}
                referenceYear={referenceYear}
                onChange={(filter: PrintFilter) => {
                  if (!filterAllowed(filter, teamStandings ? 'TEAM' : 'PLAYER')) {
                    return
                  }
                  void update('filter', { filter })
                }}
              />
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  )
}

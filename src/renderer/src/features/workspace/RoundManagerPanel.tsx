import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Eraser,
  Flag,
  GripVertical,
  Hand,
  ListOrdered,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ShieldAlert,
  Swords,
  UserMinus,
  UserPlus
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AvailabilityInput,
  DraftPairingInput,
  GameResult,
  PlayerRecord,
  RoundDetailView,
  RoundGameView,
  RoundManagerState,
  RoundMatchView,
  RoundOverview,
  RoundParticipantView,
  RoundWarningView
} from '@shared/domain'
import { errorMessage, formatDate, unwrap, UiError } from '../../lib/format'
import {
  draftParticipantLabel,
  draftRowsFromMatches,
  eligibleDraftParticipants,
  updateDraftRowSelection,
  validateDraftRows,
  type DraftPairingRow
} from '../../lib/draftPairings'
import {
  byeTypeLabel,
  cacheWarningMessage,
  roundStatusLabel,
  roundWarningMessage
} from '../../lib/labels'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  Panel,
  SectionTitle,
  Select
} from '../../components/ui'
import { ErrorAlert, TechnicalDetails, TechnicalRow } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'
import { StandingsTable } from './StandingsTable'

interface FocusItem {
  readonly key: string
  readonly match: RoundMatchView
  readonly boardNumber: number | null
  readonly pending: boolean
  readonly vacancy: boolean
}

type PairingSaveOutcome =
  | { readonly ok: true }
  | { readonly ok: false; readonly error: unknown }

function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  const tag = target.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable
  )
}

function statusTone(status: RoundOverview['status']): 'neutral' | 'emerald' | 'sky' {
  if (status === 'PUBLISHED') return 'emerald'
  if (status === 'COMPLETED') return 'sky'
  return 'neutral'
}

function roundLabel(status: RoundOverview['status']): string {
  return roundStatusLabel(status)
}

function pointsLabel(valueX2: number): string {
  return (valueX2 / 2).toFixed(valueX2 % 2 === 0 ? 0 : 1)
}

function extractLineups(
  match: RoundMatchView,
  boards: number
): { home: (string | null)[]; away: (string | null)[] } {
  const home: (string | null)[] = Array.from({ length: boards }, () => null)
  const away: (string | null)[] = Array.from({ length: boards }, () => null)

  for (const game of match.games) {
    const index = game.boardNumber - 1

    if (index < 0 || index >= boards) {
      continue
    }

    if (game.boardNumber % 2 === 1) {
      home[index] = game.whitePlayerId
      away[index] = game.blackPlayerId
    } else {
      home[index] = game.blackPlayerId
      away[index] = game.whitePlayerId
    }
  }

  return { home, away }
}

function playerName(
  players: readonly PlayerRecord[],
  playerId: string | null
): string {
  if (playerId === null) {
    return 'Vacante'
  }

  const player = players.find((entry) => entry.id === playerId)
  return player === undefined ? playerId : `${player.lastName} ${player.firstName}`
}

function WarningList({
  warnings,
  onAcknowledge,
  resolveName,
  busy
}: {
  warnings: readonly RoundWarningView[]
  onAcknowledge: (warningId: string) => void
  resolveName: (entityIds: readonly string[]) => string | null
  busy: boolean
}): JSX.Element | null {
  if (warnings.length === 0) {
    return null
  }

  return (
    <div className="grid gap-2">
      {warnings.map((warning) => (
        <div
          key={warning.id}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3 py-2 text-[11px] leading-5 ${
            warning.acknowledged
              ? 'border-white/5 bg-white/[0.02] text-slate-500'
              : 'border-amber-400/20 bg-amber-400/10 text-amber-100'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <div>
              {roundWarningMessage(warning.code, {
                tableNumber: warning.tableNumber,
                name: resolveName(warning.entityIds)
              })}
              {warning.tableNumber === null ? null : (
                <span className="ml-2 text-[10px] text-amber-200/70">
                  tavolo {warning.tableNumber}
                </span>
              )}
            </div>
          </div>
          {warning.acknowledged ? (
            <Badge tone="neutral">Presa visione</Badge>
          ) : (
            <Button
              variant="ghost"
              className="px-2 py-1 text-[10px]"
              onClick={() => onAcknowledge(warning.id)}
              disabled={busy}
            >
              <CheckCircle2 size={12} />
              Prendi visione
            </Button>
          )}
        </div>
      ))}
    </div>
  )
}

function ResultControl({
  result,
  disabled,
  vacancy = false,
  onResult,
  onForfeit,
  focused,
  registerFocus
}: {
  result: GameResult | null
  disabled: boolean
  vacancy?: boolean
  onResult: (result: GameResult) => void
  onForfeit: () => void
  focused: boolean
  registerFocus: (element: HTMLDivElement | null) => void
}): JSX.Element {
  return (
    <div
      ref={registerFocus}
      tabIndex={-1}
      className={`flex flex-wrap items-center gap-1 rounded-lg px-1 py-0.5 ${
        focused ? 'bg-emerald-400/10 ring-1 ring-emerald-400/40' : ''
      }`}
    >
      {result === null ? (
        <span className="numeric px-2 text-xs text-slate-500">Riposo</span>
      ) : (
        <>
          <button
            type="button"
            onClick={() => onResult('1-0')}
            disabled={disabled || vacancy}
            className={`numeric rounded-md border px-2 py-1 text-[11px] transition ${
              result === '1-0'
                ? 'border-emerald-400/40 bg-emerald-400/20 text-emerald-100'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-100'
            }`}
            title="1 = 1–0"
          >
            1–0
          </button>
          <button
            type="button"
            onClick={() => onResult('1/2-1/2')}
            disabled={disabled || vacancy}
            className={`numeric rounded-md border px-2 py-1 text-[11px] transition ${
              result === '1/2-1/2'
                ? 'border-emerald-400/40 bg-emerald-400/20 text-emerald-100'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-100'
            }`}
            title="2 oppure = = ½–½"
          >
            ½–½
          </button>
          <button
            type="button"
            onClick={() => onResult('0-1')}
            disabled={disabled || vacancy}
            className={`numeric rounded-md border px-2 py-1 text-[11px] transition ${
              result === '0-1'
                ? 'border-emerald-400/40 bg-emerald-400/20 text-emerald-100'
                : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-100'
            }`}
            title="0 = 0–1"
          >
            0–1
          </button>
          <button
            type="button"
            onClick={onForfeit}
            disabled={disabled}
            className={`rounded-md border px-2 py-1 text-[10px] transition ${
              result === '1F-0F' || result === '0F-1F' || result === '0F-0F'
                ? 'border-amber-400/50 bg-amber-400/20 text-amber-100'
                : 'border-amber-400/20 bg-amber-400/10 text-amber-200 hover:bg-amber-400/15'
            }`}
            title="Forfait (F)"
          >
            Forfait
          </button>
          {result !== 'PENDING' && !disabled && !vacancy ? (
            <button
              type="button"
              onClick={() => onResult('PENDING')}
              className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-1 text-slate-500 transition hover:text-slate-200"
              title="Cancella il risultato"
            >
              <Eraser size={12} />
            </button>
          ) : null}
        </>
      )}
    </div>
  )
}

export function RoundManagerPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [state, setState] = useState<RoundManagerState | null>(null)
  const [selectedRound, setSelectedRound] = useState<number | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const [draggedTable, setDraggedTable] = useState<number | null>(null)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const [forfeitItem, setForfeitItem] = useState<FocusItem | null>(null)
  const [lineupMatch, setLineupMatch] = useState<RoundMatchView | null>(null)
  const [pairingEditorOpen, setPairingEditorOpen] = useState(false)
  const [availabilityOpen, setAvailabilityOpen] = useState(false)
  const [matchForfeit, setMatchForfeit] = useState<RoundMatchView | null>(null)
  const focusRefs = useRef(new Map<string, HTMLElement>())
  const savingRef = useRef(false)
  const latestRevision = useRef(0)

  const load = useCallback(async (roundNumber: number | null): Promise<void> => {
    const response = await window.arbiterDesk.rounds.getState(
      roundNumber === null ? {} : { roundNumber }
    )
    const data = unwrap(response)

    if (data.revision < latestRevision.current) {
      return
    }

    latestRevision.current = data.revision
    setState(data)

    if (roundNumber === null) {
      setSelectedRound(
        data.detail?.roundNumber ?? data.suggestedRoundNumber
      )
    }
  }, [])

  useEffect(() => {
    void load(selectedRound)
  }, [selectedRound, snapshot.tournament.revision, load])

  const run = async (
    key: string,
    task: () => Promise<unknown>,
    nextRound?: number
  ): Promise<boolean> => {
    if (savingRef.current) {
      return false
    }

    savingRef.current = true
    setBusy(key)
    setError(null)

    try {
      await task()
      await refresh()
      setSelectedRound(nextRound ?? selectedRound)
      await load(nextRound ?? selectedRound)
      return true
    } catch (actionError) {
      const message = errorMessage(actionError)
      setError(actionError)
      notify(message, 'error')

      try {
        await refresh()
        await load(selectedRound)
      } catch {
        // The original action error remains the useful message.
      }

      return false
    } finally {
      savingRef.current = false
      setBusy(null)
    }
  }

  const tournament = snapshot.tournament
  const detail = state?.detail ?? null
  const mode = tournament.mode
  const boards = tournament.boardsPerTeam
  const players = snapshot.players

  const resolveParticipantName = (entityIds: readonly string[]): string | null => {
    const entityId = entityIds[0]

    if (entityId === undefined) {
      return null
    }

    const match = detail?.matches.find(
      (entry) =>
        entry.whiteEntityId === entityId || entry.blackEntityId === entityId
    )

    if (match !== undefined) {
      return match.whiteEntityId === entityId ? match.whiteName : match.blackName
    }

    const player = players.find((entry) => entry.id === entityId)
    return player === undefined ? null : `${player.lastName} ${player.firstName}`
  }

  const focusItems = useMemo<FocusItem[]>(() => {
    if (
      detail === null ||
      detail.status !== 'PUBLISHED' ||
      state?.tournamentStatus !== 'ACTIVE'
    ) {
      return []
    }

    const items: FocusItem[] = []

    for (const match of detail.matches) {
      if (match.byeType !== 'NONE') {
        continue
      }

      if (mode === 'INDIVIDUAL') {
        items.push({
          key: `m:${match.id}`,
          match,
          boardNumber: null,
          pending: match.result === 'PENDING' || match.result === null,
          vacancy: false
        })
        continue
      }

      for (const game of match.games) {
        items.push({
          key: `b:${match.id}:${game.boardNumber}`,
          match,
          boardNumber: game.boardNumber,
          pending: game.result === 'PENDING',
          vacancy:
            game.whitePlayerId === null || game.blackPlayerId === null
        })
      }
    }

    return items
  }, [detail, mode, state?.tournamentStatus])

  useEffect(() => {
    if (detail?.status !== 'PUBLISHED') {
      setFocusKey(null)
      return
    }

    const current = focusItems.find((item) => item.key === focusKey)

    if (current !== undefined) {
      return
    }

    const firstPending = focusItems.find((item) => item.pending) ?? focusItems[0]
    setFocusKey(firstPending?.key ?? null)
  }, [detail?.status, detail?.roundNumber, focusItems, focusKey])

  useEffect(() => {
    if (focusKey === null) {
      return
    }

    focusRefs.current.get(focusKey)?.focus()
  }, [focusKey])

  const saveItem = async (item: FocusItem, result: GameResult): Promise<void> => {
    const index = focusItems.findIndex((entry) => entry.key === item.key)
    const next =
      focusItems.slice(index + 1).find((entry) => entry.pending) ??
      focusItems[index + 1] ??
      focusItems[0]

    const success = await run(`save:${item.key}`, () =>
      mode === 'INDIVIDUAL' || item.boardNumber === null
        ? window.arbiterDesk.rounds.enterResult({
            roundNumber: detail?.roundNumber as number,
            tableNumber: item.match.tableNumber,
            result
          })
        : window.arbiterDesk.rounds.enterBoardResult({
            roundNumber: detail?.roundNumber as number,
            tableNumber: item.match.tableNumber,
            boardNumber: item.boardNumber,
            result
          })
    )

    if (success) {
      setFocusKey(next?.key ?? null)
    }
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (
        detail?.status !== 'PUBLISHED' ||
        isTextTarget(event.target) ||
        forfeitItem !== null ||
        lineupMatch !== null ||
        pairingEditorOpen ||
        availabilityOpen ||
        matchForfeit !== null ||
        busy !== null
      ) {
        return
      }

      if (focusItems.length === 0) {
        return
      }

      const index = Math.max(
        0,
        focusItems.findIndex((item) => item.key === focusKey)
      )
      const current = focusItems[index]

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const delta = event.key === 'ArrowDown' ? 1 : -1
        const nextIndex = Math.min(
          Math.max(index + delta, 0),
          focusItems.length - 1
        )
        setFocusKey(focusItems[nextIndex]?.key ?? null)
        return
      }

      if (current === undefined) {
        return
      }

      if (
        current.vacancy &&
        (event.key === '1' || event.key === '2' || event.key === '0')
      ) {
        event.preventDefault()
        setForfeitItem(current)
        return
      }

      if (event.key === '1') {
        event.preventDefault()
        void saveItem(current, '1-0')
        return
      }

      if (event.key === '2' || event.key === '=' || event.key === '+') {
        event.preventDefault()
        void saveItem(current, '1/2-1/2')
        return
      }

      if (event.key === '0') {
        event.preventDefault()
        void saveItem(current, '0-1')
        return
      }

      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault()
        setForfeitItem(current)
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [
    busy,
    detail?.status,
    availabilityOpen,
    focusItems,
    focusKey,
    forfeitItem,
    lineupMatch,
    pairingEditorOpen,
    matchForfeit
  ])

  const generate = async (): Promise<void> => {
    if (state === null) {
      return
    }

    const roundNumber = detail?.roundNumber ?? state.suggestedRoundNumber
    const existing = state.rounds.find((round) => round.roundNumber === roundNumber)
    const previous = state.rounds.find(
      (round) => round.roundNumber === roundNumber - 1
    )

    if (existing !== undefined && existing.status !== 'DRAFT') {
      if (
        !window.confirm(
          `Rigenerare il turno ${roundNumber}? I risultati inseriti saranno eliminati. Verrà prima creata una copia di sicurezza.`
        )
      ) {
        return
      }
    }

    const confirmPendingPrevious =
      previous !== undefined && previous.status !== 'COMPLETED'

    if (confirmPendingPrevious) {
      if (
        !window.confirm(
          `Il turno ${roundNumber - 1} non è ancora concluso. Generare comunque il turno ${roundNumber} con risultati incompleti?`
        )
      ) {
        return
      }
    }

    await run(
      'generate',
      () =>
        window.arbiterDesk.rounds.generate({
          roundNumber,
          regenerate: existing !== undefined,
          confirmDestructive:
            existing !== undefined && existing.status !== 'DRAFT',
          confirmPendingPrevious
        }),
      roundNumber
    )
  }

  const swapTables = async (targetTable: number): Promise<void> => {
    if (
      detail === null ||
      detail.status !== 'DRAFT' ||
      draggedTable === null ||
      draggedTable === targetTable
    ) {
      setDraggedTable(null)
      return
    }

    const pairings = detail.matches.map((match) => ({
      tableNumber: match.tableNumber,
      whiteEntityId: match.whiteEntityId,
      blackEntityId: match.blackEntityId,
      byeType: match.byeType
    }))
    const from = pairings.find((pairing) => pairing.tableNumber === draggedTable)
    const to = pairings.find((pairing) => pairing.tableNumber === targetTable)

    if (from === undefined || to === undefined) {
      setDraggedTable(null)
      return
    }

    const swapped = pairings.map((pairing) => {
      if (pairing.tableNumber === draggedTable) {
        return {
          ...pairing,
          whiteEntityId: to.whiteEntityId,
          blackEntityId: to.blackEntityId,
          byeType: to.byeType
        }
      }

      if (pairing.tableNumber === targetTable) {
        return {
          ...pairing,
          whiteEntityId: from.whiteEntityId,
          blackEntityId: from.blackEntityId,
          byeType: from.byeType
        }
      }

      return pairing
    })

    setDraggedTable(null)
    await run('swap', () =>
      window.arbiterDesk.rounds.savePairings({
        roundNumber: detail.roundNumber,
        pairings: swapped
      })
    )
  }

  const saveEditedPairings = async (
    roundNumber: number,
    pairings: readonly DraftPairingInput[]
  ): Promise<PairingSaveOutcome> => {
    if (savingRef.current) {
      return {
        ok: false,
        error: new UiError(
          'INVALID_INPUT',
          'Another operation is already in progress',
          undefined,
          'Operazione già in corso. Attendi e riprova.'
        )
      }
    }

    savingRef.current = true
    setBusy('pairingsEditor')
    setError(null)

    try {
      unwrap(await window.arbiterDesk.rounds.savePairings({ roundNumber, pairings }))
      await refresh()
      setSelectedRound(roundNumber)
      await load(roundNumber)
      return { ok: true }
    } catch (actionError) {
      const message = errorMessage(actionError)
      setError(actionError)
      notify(message, 'error')

      try {
        await refresh()
        await load(selectedRound)
      } catch {
        // The original action error remains the useful message.
      }

      return { ok: false, error: actionError }
    } finally {
      savingRef.current = false
      setBusy(null)
    }
  }

  if (state === null) {
    return (
      <Panel className="p-6">
        <p className="text-xs text-slate-500">Caricamento del round manager…</p>
      </Panel>
    )
  }

  const suggested = state.suggestedRoundNumber
  const targetRound = detail?.roundNumber ?? suggested

  return (
    <div className="grid gap-5 xl:grid-cols-[250px_minmax(0,1fr)]">
      <Panel className="p-4">
        <SectionTitle title="Turni" />

        <div className="mt-4 grid gap-1.5">
          {state.rounds.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 px-3 py-4 text-[11px] leading-5 text-slate-500">
              Nessun turno generato. Il primo turno crea una bozza modificabile.
            </p>
          ) : (
            state.rounds.map((round) => (
              <button
                key={round.roundNumber}
                type="button"
                onClick={() => setSelectedRound(round.roundNumber)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  round.roundNumber === targetRound
                    ? 'border-emerald-400/30 bg-emerald-400/10'
                    : 'border-white/5 bg-white/[0.02] hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="numeric text-sm text-slate-200">
                    {round.roundNumber}
                  </span>
                  <Badge tone={statusTone(round.status)}>{roundLabel(round.status)}</Badge>
                  {round.stale ? <Badge tone="amber">Da verificare</Badge> : null}
                </span>
                <span className="numeric text-[10px] text-slate-500">
                  {round.matchCount} tavoli
                  {round.pendingCount > 0 ? ` · ${round.pendingCount} da giocare` : ''}
                </span>
              </button>
            ))
          )}

          {state.rounds.some((round) => round.roundNumber === suggested) ? null : (
            <button
              type="button"
              onClick={() => setSelectedRound(suggested)}
              className={`flex items-center justify-between rounded-xl border border-dashed px-3 py-2 text-left transition ${
                targetRound === suggested
                  ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              <span className="text-xs">Turno {suggested}</span>
              <ChevronRight size={13} />
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-2">
          <Button
            variant={detail === null ? 'primary' : 'secondary'}
            onClick={() => void generate()}
            disabled={busy !== null || tournament.status !== 'ACTIVE'}
            title={
              detail === null
                ? undefined
                : 'Rigenera il turno: i risultati inseriti saranno eliminati'
            }
          >
            <CalendarRange size={14} />
            {detail === null
              ? `Genera turno ${suggested}`
              : `Rigenera turno ${detail.roundNumber}`}
          </Button>
          <Button
            variant="ghost"
            onClick={() => setAvailabilityOpen(true)}
            disabled={busy !== null}
          >
            <Hand size={14} />
            Disponibilità e ritiri
          </Button>
        </div>

        <details className="mt-4 rounded-xl border border-white/5 bg-surface-950/40 px-3 py-2 text-[11px] leading-5 text-slate-400">
          <summary className="cursor-pointer select-none font-medium text-slate-300">
            Scorciatoie da tastiera
          </summary>
          <p className="mt-1">1 = 1–0 · 2 o = = ½–½ · 0 = 0–1</p>
          <p>F = forfait · frecce = riga successiva</p>
        </details>

        {tournament.status !== 'ACTIVE' ? (
          <p className="mt-3 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[11px] leading-4 text-amber-200">
            Attiva il torneo per generare i turni e inserire i risultati.
          </p>
        ) : null}
      </Panel>

      <div className="grid gap-4">
        <Panel className="p-5">
          <SectionTitle
            title={
              detail === null
                ? `Turno ${suggested}`
                : `Turno ${detail.roundNumber} · ${roundLabel(detail.status)}`
            }
            action={
              detail === null ? null : (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(detail.status)}>{roundLabel(detail.status)}</Badge>
                  {busy === null ? null : <Badge tone="sky">Salvataggio…</Badge>}
                  {detail.stale ? <Badge tone="amber">Da verificare</Badge> : null}
                  <Button variant="ghost" onClick={() => setInfoOpen(true)}>
                    Info turno
                  </Button>
                  {detail.status === 'DRAFT' ? (
                    <>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setError(null)
                          setPairingEditorOpen(true)
                        }}
                        disabled={busy !== null || state.tournamentStatus !== 'ACTIVE'}
                      >
                        <Pencil size={14} />
                        Modifica abbinamenti
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() =>
                          void run('publish', () =>
                            window.arbiterDesk.rounds.publish(detail.roundNumber)
                          )
                        }
                        disabled={busy !== null || state.tournamentStatus !== 'ACTIVE'}
                      >
                        <CheckCircle2 size={14} />
                        Pubblica abbinamenti
                      </Button>
                    </>
                  ) : null}
                  {detail.status === 'PUBLISHED' ? (
                    <Button
                      variant="primary"
                      onClick={() =>
                        void run('complete', () =>
                          window.arbiterDesk.rounds.complete(detail.roundNumber)
                        )
                      }
                      disabled={busy !== null}
                    >
                      <Flag size={14} />
                      Concludi turno
                    </Button>
                  ) : null}
                  {detail.status === 'COMPLETED' ? (
                    <Button
                      onClick={() => {
                        if (
                          window.confirm(
                            'Riaprire il turno? Le classifiche saranno ricalcolate.'
                          )
                        ) {
                          void run('reopen', () =>
                            window.arbiterDesk.rounds.reopen(detail.roundNumber)
                          )
                        }
                      }}
                      disabled={busy !== null}
                    >
                      <RefreshCw size={14} />
                      Riapri turno
                    </Button>
                  ) : null}
                </div>
              )
            }
          />

          <ErrorAlert error={error} className="mt-4" />

          {state.cacheWarnings.length === 0 ? null : (
            <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 px-4 py-3 text-[11px] leading-5 text-amber-100">
              <p className="font-medium text-amber-300">Verifica dei punteggi</p>
              <ul className="mt-1 list-disc pl-5">
                {state.cacheWarnings.map((warning) => (
                  <li key={warning}>{cacheWarningMessage(warning)}</li>
                ))}
              </ul>
            </div>
          )}

          {detail === null ? (
            <div className="mt-5">
              <EmptyState
                icon={<Swords size={28} />}
                title="Turno non generato"
                body="Genera il turno per creare gli abbinamenti."
              />
            </div>
          ) : (
            <>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  ['Tavoli', detail.matches.length],
                  ['Da giocare', detail.pendingCount]
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex min-w-[9rem] items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/35 px-3 py-2"
                  >
                    <span className="text-[11px] text-slate-500">{label}</span>
                    <span className="numeric text-sm text-slate-200">{value}</span>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <WarningList
                  warnings={detail.warnings}
                  busy={busy !== null}
                  resolveName={resolveParticipantName}
                  onAcknowledge={(warningId) =>
                    void run(`ack:${warningId}`, () =>
                      window.arbiterDesk.rounds.acknowledgeWarning({
                        roundNumber: detail.roundNumber,
                        warningId
                      })
                    )
                  }
                />
              </div>

              <MatchTables
                detail={detail}
                mode={mode}
                boards={boards}
                players={players}
                teams={state.participants}
                tournamentActive={state.tournamentStatus === 'ACTIVE'}
                busy={busy !== null}
                focusKey={focusKey}
                focusRefs={focusRefs}
                draggedTable={draggedTable}
                setDraggedTable={setDraggedTable}
                onDropTable={swapTables}
                onInvert={(match) =>
                  void run(`invert:${match.id}`, () =>
                    window.arbiterDesk.rounds.invertMatch({
                      roundNumber: detail.roundNumber,
                      tableNumber: match.tableNumber
                    })
                  )
                }
                onLineups={(match) => setLineupMatch(match)}
                onMatchForfeit={(match) => setMatchForfeit(match)}
                onResult={(match, result) =>
                  void run(`result:${match.id}`, () =>
                    window.arbiterDesk.rounds.enterResult({
                      roundNumber: detail.roundNumber,
                      tableNumber: match.tableNumber,
                      result
                    })
                  )
                }
                onBoardResult={(match, game, result) =>
                  void run(`board:${match.id}:${game.boardNumber}`, () =>
                    window.arbiterDesk.rounds.enterBoardResult({
                      roundNumber: detail.roundNumber,
                      tableNumber: match.tableNumber,
                      boardNumber: game.boardNumber,
                      result
                    })
                  )
                }
                onForfeit={(match, game) =>
                  setForfeitItem({
                    key:
                      game === null
                        ? `m:${match.id}`
                        : `b:${match.id}:${game.boardNumber}`,
                    match,
                    boardNumber: game?.boardNumber ?? null,
                    pending: true,
                    vacancy:
                      game === null
                        ? false
                        : game.whitePlayerId === null ||
                          game.blackPlayerId === null
                  })
                }
              />
            </>
          )}
        </Panel>

        <Panel className="p-5">
          <SectionTitle title="Classifica" />
          <div className="mt-4">
            <StandingsTable standings={state.standings} compact />
          </div>
        </Panel>
      </div>

      {infoOpen && detail !== null ? (
        <Modal
          title={`Info turno ${detail.roundNumber}`}
          description="Dati tecnici del turno, utili per assistenza e controllo."
          onClose={() => setInfoOpen(false)}
        >
          <div className="grid gap-3">
            <TechnicalDetails summary="Abbinamento">
              <TechnicalRow label="Stato" value={roundLabel(detail.status)} />
              <TechnicalRow label="Motore" value={detail.engineVersion ?? '—'} />
              <TechnicalRow label="Hash input" value={detail.inputHash ?? '—'} />
              <TechnicalRow
                label="Generato"
                value={detail.generatedAt === null ? '—' : formatDate(detail.generatedAt)}
              />
              <TechnicalRow
                label="Pubblicato"
                value={detail.publishedAt === null ? '—' : formatDate(detail.publishedAt)}
              />
              <TechnicalRow
                label="Concluso"
                value={detail.completedAt === null ? '—' : formatDate(detail.completedAt)}
              />
              <TechnicalRow
                label="Abbinamento aggiornato"
                value={detail.stale ? 'no' : 'sì'}
              />
            </TechnicalDetails>

            <TechnicalDetails summary={`Avvisi (${detail.warnings.length})`}>
              {detail.warnings.length === 0 ? (
                <p>Nessun avviso.</p>
              ) : (
                detail.warnings.map((warning) => (
                  <TechnicalRow
                    key={warning.id}
                    label={warning.code}
                    value={warning.message}
                  />
                ))
              )}
            </TechnicalDetails>
          </div>
        </Modal>
      ) : null}

      {forfeitItem === null ? null : (
        <ForfeitPicker
          mode={mode}
          whiteVacant={
            forfeitItem.boardNumber === null
              ? false
              : forfeitItem.match.games.find(
                  (game) => game.boardNumber === forfeitItem.boardNumber
                )?.whitePlayerId === null
          }
          blackVacant={
            forfeitItem.boardNumber === null
              ? false
              : forfeitItem.match.games.find(
                  (game) => game.boardNumber === forfeitItem.boardNumber
                )?.blackPlayerId === null
          }
          onClose={() => setForfeitItem(null)}
          onSelect={(result) => {
            const item = forfeitItem
            setForfeitItem(null)
            void (mode === 'INDIVIDUAL' || item.boardNumber === null
              ? run(`forfeit:${item.key}`, () =>
                  window.arbiterDesk.rounds.enterResult({
                    roundNumber: detail?.roundNumber as number,
                    tableNumber: item.match.tableNumber,
                    result
                  })
                )
              : run(`forfeit:${item.key}`, () =>
                  window.arbiterDesk.rounds.enterBoardResult({
                    roundNumber: detail?.roundNumber as number,
                    tableNumber: item.match.tableNumber,
                    boardNumber: item.boardNumber as number,
                    result
                  })
                ))
          }}
        />
      )}

      {lineupMatch === null || detail === null ? null : (
        <LineupModal
          match={lineupMatch}
          boards={boards}
          enforceBoardOrder={tournament.enforceBoardOrder}
          roundNumber={detail.roundNumber}
          published={detail.status !== 'DRAFT'}
          players={players}
          teams={state.participants}
          onClose={() => setLineupMatch(null)}
          onSubmit={(home, away, confirmCorrection) => {
            const match = lineupMatch
            setLineupMatch(null)
            void run('lineups', () =>
              window.arbiterDesk.rounds.saveLineups({
                roundNumber: detail.roundNumber,
                tableNumber: match.tableNumber,
                homePlayerIds: home,
                awayPlayerIds: away,
                confirmCorrection
              })
            )
          }}
        />
      )}

      {pairingEditorOpen && detail !== null ? (
        <PairingEditorModal
          detail={detail}
          participants={state.participants}
          busy={busy !== null}
          onClose={() => setPairingEditorOpen(false)}
          onSubmit={saveEditedPairings}
        />
      ) : null}

      {availabilityOpen ? (
        <AvailabilityModal
          state={state}
          onClose={() => setAvailabilityOpen(false)}
          onAction={(input) => {
            setAvailabilityOpen(false)
            void run('availability', () =>
              window.arbiterDesk.rounds.setAvailability(input)
            )
          }}
        />
      ) : null}

      {matchForfeit === null || detail === null ? null : (
        <MatchForfeitModal
          match={matchForfeit}
          onClose={() => setMatchForfeit(null)}
          onSelect={(winnerEntityId) => {
            const match = matchForfeit
            setMatchForfeit(null)
            void run('matchForfeit', () =>
              window.arbiterDesk.rounds.matchForfeit({
                roundNumber: detail.roundNumber,
                tableNumber: match.tableNumber,
                winnerEntityId
              })
            )
          }}
        />
      )}
    </div>
  )
}

function PairingEditorModal({
  detail,
  participants,
  busy,
  onClose,
  onSubmit
}: {
  detail: RoundDetailView
  participants: readonly RoundParticipantView[]
  busy: boolean
  onClose: () => void
  onSubmit: (
    roundNumber: number,
    pairings: readonly DraftPairingInput[]
  ) => Promise<PairingSaveOutcome>
}): JSX.Element {
  const roundNumber = detail.roundNumber
  const [rows, setRows] = useState<readonly DraftPairingRow[]>(() =>
    draftRowsFromMatches(detail.matches)
  )
  const [localError, setLocalError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<unknown>(null)
  const [submitting, setSubmitting] = useState(false)
  const playedOptions = useMemo(
    () => eligibleDraftParticipants(participants, roundNumber),
    [participants, roundNumber]
  )
  const requestedByeOptions = useMemo(
    () => eligibleDraftParticipants(participants, roundNumber, 'REQUESTED_BYE'),
    [participants, roundNumber]
  )
  const locked = submitting || busy

  const updateRow = (
    tableNumber: number,
    selection: {
      readonly whiteEntityId?: string | null
      readonly blackEntityId?: string | null
    }
  ): void => {
    setLocalError(null)
    setServerError(null)
    setRows((current) => updateDraftRowSelection(current, tableNumber, selection))
  }

  const optionList = (
    options: readonly RoundParticipantView[],
    selectedId: string | null
  ): JSX.Element => {
    const selectedUnavailable =
      selectedId !== null && !options.some((participant) => participant.id === selectedId)
    const selected = selectedUnavailable
      ? participants.find((participant) => participant.id === selectedId)
      : undefined

    return (
      <>
        {selected === undefined ? null : (
          <option value={selected.id} disabled>
            {draftParticipantLabel(selected)} (non disponibile)
          </option>
        )}
        {options.map((participant) => (
          <option key={participant.id} value={participant.id}>
            {draftParticipantLabel(participant)}
          </option>
        ))}
      </>
    )
  }

  const submit = async (): Promise<void> => {
    if (locked) {
      return
    }

    const validation = validateDraftRows(rows)

    if (!validation.ok) {
      setServerError(null)
      setLocalError(validation.issue.message)
      return
    }

    setLocalError(null)
    setServerError(null)
    setSubmitting(true)

    let outcome: PairingSaveOutcome

    try {
      outcome = await onSubmit(roundNumber, validation.pairings)
    } catch (error) {
      outcome = { ok: false, error }
    }

    if (outcome.ok) {
      onClose()
      return
    }

    setSubmitting(false)
    setServerError(outcome.error)
  }

  return (
    <Modal
      title={`Modifica abbinamenti · Turno ${roundNumber}`}
      description="Correggi i partecipanti della bozza. Tavoli e tipi di riposo restano invariati; gli avvisi saranno aggiornati dopo il salvataggio."
      onClose={locked ? () => undefined : onClose}
      wide
    >
      <div className="grid gap-4">
        {localError === null ? null : (
          <p
            role="alert"
            className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs leading-5 text-rose-200"
          >
            {localError}
          </p>
        )}
        {serverError === null ? null : <ErrorAlert error={serverError} />}

        <div className="grid gap-3">
          {rows.map((row) => {
            const isBye = row.byeType !== 'NONE'
            const options =
              row.byeType === 'REQUESTED_BYE' ? requestedByeOptions : playedOptions

            return (
              <div
                key={row.tableNumber}
                className="rounded-2xl border border-white/5 bg-surface-950/35 p-4"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="numeric text-xs font-semibold text-slate-200">
                    Tavolo {row.tableNumber}
                  </span>
                  {isBye ? <Badge tone="amber">{byeTypeLabel(row.byeType)}</Badge> : null}
                </div>

                {isBye ? (
                  <div className="mt-3">
                    <Field label="Partecipante a riposo">
                      <Select
                        value={row.whiteEntityId ?? ''}
                        disabled={locked}
                        onChange={(event) =>
                          updateRow(row.tableNumber, {
                            whiteEntityId:
                              event.target.value === '' ? null : event.target.value
                          })
                        }
                      >
                        <option value="">Seleziona partecipante…</option>
                        {optionList(options, row.whiteEntityId)}
                      </Select>
                    </Field>
                  </div>
                ) : (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label="Bianco / Casa">
                      <Select
                        value={row.whiteEntityId ?? ''}
                        disabled={locked}
                        onChange={(event) =>
                          updateRow(row.tableNumber, {
                            whiteEntityId:
                              event.target.value === '' ? null : event.target.value
                          })
                        }
                      >
                        <option value="">Seleziona partecipante…</option>
                        {optionList(options, row.whiteEntityId)}
                      </Select>
                    </Field>
                    <Field label="Nero / Ospite">
                      <Select
                        value={row.blackEntityId ?? ''}
                        disabled={locked}
                        onChange={(event) =>
                          updateRow(row.tableNumber, {
                            blackEntityId:
                              event.target.value === '' ? null : event.target.value
                          })
                        }
                      >
                        <option value="">Seleziona partecipante…</option>
                        {optionList(options, row.blackEntityId)}
                      </Select>
                    </Field>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[11px] leading-4 text-amber-200">
          Gli incontri già giocati e gli squilibri di colore non bloccano il salvataggio:
          verranno segnalati come avvisi.
        </p>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={locked}>
            Annulla
          </Button>
          <Button variant="primary" onClick={() => void submit()} disabled={locked}>
            {submitting ? 'Salvataggio…' : 'Salva abbinamenti'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function MatchTables({
  detail,
  mode,
  boards,
  players,
  teams,
  tournamentActive,
  busy,
  focusKey,
  focusRefs,
  draggedTable,
  setDraggedTable,
  onDropTable,
  onInvert,
  onLineups,
  onMatchForfeit,
  onResult,
  onBoardResult,
  onForfeit
}: {
  detail: RoundDetailView
  mode: 'INDIVIDUAL' | 'TEAM'
  boards: number
  players: readonly PlayerRecord[]
  teams: RoundManagerState['participants']
  tournamentActive: boolean
  busy: boolean
  focusKey: string | null
  focusRefs: { current: Map<string, HTMLElement> }
  draggedTable: number | null
  setDraggedTable: (table: number | null) => void
  onDropTable: (table: number) => Promise<void>
  onInvert: (match: RoundMatchView) => void
  onLineups: (match: RoundMatchView) => void
  onMatchForfeit: (match: RoundMatchView) => void
  onResult: (match: RoundMatchView, result: GameResult) => void
  onBoardResult: (
    match: RoundMatchView,
    game: RoundGameView,
    result: GameResult
  ) => void
  onForfeit: (match: RoundMatchView, game: RoundGameView | null) => void
}): JSX.Element {
  const editable = detail.status === 'DRAFT' && tournamentActive
  const results = detail.status === 'PUBLISHED' && tournamentActive

  return (
    <div className="mt-4 overflow-auto rounded-xl border border-white/5">
      <table className="w-full min-w-[760px] border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-surface-900/95 text-[10px] uppercase tracking-[0.12em] text-slate-500">
          <tr>
            <th className="w-10 px-2 py-2.5" />
            <th className="px-3 py-2.5">Tavolo</th>
            <th className="px-3 py-2.5">Bianco / Casa</th>
            <th className="px-3 py-2.5">Risultato</th>
            <th className="px-3 py-2.5">Nero / Ospite</th>
            <th className="px-3 py-2.5 text-right">Punti</th>
            <th className="px-3 py-2.5 text-right">Azioni</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">
          {detail.matches.map((match) =>
            mode === 'INDIVIDUAL' ? (
              <tr
                key={match.id}
                draggable={editable && !busy}
                onDragStart={() => setDraggedTable(match.tableNumber)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => void onDropTable(match.tableNumber)}
                className={`bg-surface-950/20 transition hover:bg-white/[0.025] ${
                  draggedTable === match.tableNumber ? 'opacity-50' : ''
                }`}
              >
                <td className="px-2 py-2 text-slate-600">
                  {editable ? <GripVertical size={14} /> : null}
                </td>
                <td className="numeric px-3 py-2 text-xs text-slate-300">
                  {match.tableNumber}
                </td>
                <td className="px-3 py-2 text-xs text-slate-100">
                  {match.whiteName}
                  <MatchWarningDots warnings={match.warnings} />
                </td>
                <td className="px-3 py-2">
                  <ResultControl
                    result={match.result}
                    disabled={!results || busy}
                    onResult={(result) => onResult(match, result)}
                    onForfeit={() => onForfeit(match, null)}
                    focused={focusKey === `m:${match.id}`}
                    registerFocus={(element) => {
                      if (element === null) {
                        focusRefs.current.delete(`m:${match.id}`)
                      } else {
                        focusRefs.current.set(`m:${match.id}`, element)
                      }
                    }}
                  />
                </td>
                <td className="px-3 py-2 text-xs text-slate-100">
                  {match.blackName ?? 'Riposo'}
                </td>
                <td className="numeric px-3 py-2 text-right text-[11px] text-slate-400">
                  {pointsLabel(match.whiteBoardPointsX2)} –{' '}
                  {pointsLabel(match.blackBoardPointsX2)}
                </td>
                <td className="px-3 py-2">
                  <MatchActions
                    match={match}
                    mode={mode}
                    editable={editable}
                    canManageResults={results}
                    busy={busy}
                    onInvert={onInvert}
                    onLineups={onLineups}
                    onMatchForfeit={onMatchForfeit}
                  />
                </td>
              </tr>
            ) : (
              <TeamMatchBlock
                key={match.id}
                match={match}
                boards={boards}
                players={players}
                teams={teams}
                editable={editable}
                results={results}
                busy={busy}
                focusKey={focusKey}
                focusRefs={focusRefs}
                dragged={draggedTable === match.tableNumber}
                onDragStart={() => setDraggedTable(match.tableNumber)}
                onDrop={() => void onDropTable(match.tableNumber)}
                onInvert={onInvert}
                onLineups={onLineups}
                onMatchForfeit={onMatchForfeit}
                onBoardResult={onBoardResult}
                onForfeit={onForfeit}
              />
            )
          )}
        </tbody>
      </table>
    </div>
  )
}

function TeamMatchBlock({
  match,
  boards,
  players,
  teams,
  editable,
  results,
  busy,
  focusKey,
  focusRefs,
  dragged,
  onDragStart,
  onDrop,
  onInvert,
  onLineups,
  onMatchForfeit,
  onBoardResult,
  onForfeit
}: {
  match: RoundMatchView
  boards: number
  players: readonly PlayerRecord[]
  teams: RoundManagerState['participants']
  editable: boolean
  results: boolean
  busy: boolean
  focusKey: string | null
  focusRefs: { current: Map<string, HTMLElement> }
  dragged: boolean
  onDragStart: () => void
  onDrop: () => void
  onInvert: (match: RoundMatchView) => void
  onLineups: (match: RoundMatchView) => void
  onMatchForfeit: (match: RoundMatchView) => void
  onBoardResult: (
    match: RoundMatchView,
    game: RoundGameView,
    result: GameResult
  ) => void
  onForfeit: (match: RoundMatchView, game: RoundGameView | null) => void
}): JSX.Element {
  const home = teams.find((team) => team.id === match.whiteEntityId)
  const away = teams.find((team) => team.id === match.blackEntityId)
  const isBye = match.byeType !== 'NONE'

  return (
    <tr
      draggable={editable && !busy && !isBye}
      onDragStart={onDragStart}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDrop}
      className={`bg-surface-950/20 align-top transition hover:bg-white/[0.025] ${
        dragged ? 'opacity-50' : ''
      }`}
    >
      <td className="px-2 py-3 text-slate-600">
        {editable && !isBye ? <GripVertical size={14} /> : null}
      </td>
      <td className="numeric px-3 py-3 text-xs text-slate-300">
        {match.tableNumber}
        {isBye ? (
          <div className="mt-1 text-[10px] text-amber-300">{byeTypeLabel(match.byeType)}</div>
        ) : null}
      </td>
      <td className="px-3 py-3" colSpan={5}>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-100">
              {home?.displayName ?? match.whiteName}
              <span className="ml-2 text-[9px] uppercase tracking-[0.1em] text-emerald-300/70">
                casa
              </span>
              <MatchWarningDots warnings={match.warnings} />
            </span>
            <span className="numeric text-[11px] text-slate-400">
              Incontro {pointsLabel(match.whiteMatchPointsX2)} · Scacchiere{' '}
              {pointsLabel(match.whiteBoardPointsX2)}
            </span>
          </div>

          {isBye ? (
            <p className="rounded-lg border border-amber-400/10 bg-amber-400/5 px-3 py-2 text-[11px] text-amber-200/80">
              {byeTypeLabel(match.byeType)}
            </p>
          ) : (
            <div className="grid gap-1.5">
              {[...match.games]
                .sort((left, right) => left.boardNumber - right.boardNumber)
                .map((game) => {
                  const whitePlayer = game.whitePlayerId
                  const blackPlayer = game.blackPlayerId
                  const key = `b:${match.id}:${game.boardNumber}`

                  return (
                    <div
                      key={game.boardNumber}
                      className="grid grid-cols-[28px_minmax(0,1fr)_140px_minmax(0,1fr)] items-center gap-2 rounded-lg border border-white/5 bg-white/[0.015] px-2 py-1.5"
                    >
                      <span className="numeric text-[10px] text-slate-500">
                        {game.boardNumber}
                      </span>
                       <span className="truncate text-[11px] text-slate-200">
                         <span className="numeric mr-1 text-[9px] text-slate-500">B</span>
                         {playerName(players, whitePlayer)}
                       </span>
                      <ResultControl
                        result={game.result}
                        disabled={!results || busy}
                        vacancy={whitePlayer === null || blackPlayer === null}
                        onResult={(result) => onBoardResult(match, game, result)}
                        onForfeit={() => onForfeit(match, game)}
                        focused={focusKey === key}
                        registerFocus={(element) => {
                          if (element === null) {
                            focusRefs.current.delete(key)
                          } else {
                            focusRefs.current.set(key, element)
                          }
                        }}
                      />
                      <span className="truncate text-right text-[11px] text-slate-200">
                        <span className="numeric mr-1 text-[9px] text-slate-500">N</span>
                        {playerName(players, blackPlayer)}
                      </span>
                    </div>
                  )
                })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-100">
              {away?.displayName ?? match.blackName ?? 'BYE'}
              <span className="ml-2 text-[9px] uppercase tracking-[0.1em] text-sky-300/70">
                ospite
              </span>
            </span>
            <div className="flex items-center gap-2">
              <span className="numeric text-[11px] text-slate-400">
                Incontro {pointsLabel(match.blackMatchPointsX2)} · Scacchiere{' '}
                {pointsLabel(match.blackBoardPointsX2)}
              </span>
              <span className="numeric text-[10px] text-slate-500">
                {boards} scacchiere
              </span>
              <MatchActions
                match={match}
                mode="TEAM"
                editable={editable}
                canManageResults={results}
                busy={busy}
                onInvert={onInvert}
                onLineups={onLineups}
                onMatchForfeit={onMatchForfeit}
              />
            </div>
          </div>
        </div>
      </td>
    </tr>
  )
}

function MatchActions({
  match,
  mode,
  editable,
  canManageResults,
  busy,
  onInvert,
  onLineups,
  onMatchForfeit
}: {
  match: RoundMatchView
  mode: 'INDIVIDUAL' | 'TEAM'
  editable: boolean
  canManageResults: boolean
  busy: boolean
  onInvert: (match: RoundMatchView) => void
  onLineups: (match: RoundMatchView) => void
  onMatchForfeit: (match: RoundMatchView) => void
}): JSX.Element {
  const teamMatch = mode === 'TEAM' && match.games.length > 0

  return (
    <div className="flex items-center justify-end gap-1">
      {editable && match.byeType === 'NONE' ? (
        <Button
          variant="ghost"
          className="px-2 py-1"
          title="Inverti colori / casa-ospite"
          disabled={busy}
          onClick={() => onInvert(match)}
        >
          <RefreshCw size={12} />
        </Button>
      ) : null}
      {teamMatch && match.byeType === 'NONE' ? (
        <Button
          variant="ghost"
          className="px-2 py-1"
          title="Formazione"
          disabled={busy || (!editable && !canManageResults)}
          onClick={() => onLineups(match)}
        >
          <ListOrdered size={12} />
        </Button>
      ) : null}
      {canManageResults && match.byeType === 'NONE' ? (
        <Button
          variant="ghost"
          className="px-2 py-1 text-amber-300"
          title="Forfait dell’incontro"
          disabled={busy}
          onClick={() => onMatchForfeit(match)}
        >
          <ShieldAlert size={12} />
        </Button>
      ) : null}
      {match.isManual ? <Badge tone="amber">Modificato</Badge> : null}
    </div>
  )
}

function MatchWarningDots({
  warnings
}: {
  warnings: readonly RoundWarningView[]
}): JSX.Element | null {
  if (warnings.length === 0) {
    return null
  }

  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle">
      {warnings.map((warning) => (
        <span
          key={warning.id}
          title={roundWarningMessage(warning.code)}
          className={`inline-block h-1.5 w-1.5 rounded-full ${
            warning.acknowledged ? 'bg-slate-600' : 'bg-amber-400'
          }`}
        />
      ))}
    </span>
  )
}

function ForfeitPicker({
  mode,
  whiteVacant,
  blackVacant,
  onClose,
  onSelect
}: {
  mode: 'INDIVIDUAL' | 'TEAM'
  whiteVacant: boolean
  blackVacant: boolean
  onClose: () => void
  onSelect: (result: GameResult) => void
}): JSX.Element {
  const select = (result: GameResult): void => {
    if (result === '1F-0F' && whiteVacant) {
      return
    }

    if (result === '0F-1F' && blackVacant) {
      return
    }

    onSelect(result)
  }

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.key === '1') {
        event.preventDefault()
        select('1F-0F')
      } else if (event.key === '2') {
        event.preventDefault()
        select('0F-1F')
      } else if (event.key === '3') {
        event.preventDefault()
        select('0F-0F')
      } else if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [blackVacant, onClose, onSelect, whiteVacant])

  return (
    <Modal
      title="Risultato forfait"
      description={
        mode === 'TEAM'
          ? 'Seleziona il risultato della scacchiera. Per l’intero incontro usa l’azione Forfait.'
          : 'Seleziona il forfait del giocatore assente.'
      }
      onClose={onClose}
    >
      <div className="grid gap-2">
        {[
          ['1F–0F', 'Vittoria del Bianco per forfait', '1F-0F' as GameResult],
          ['0F–1F', 'Vittoria del Nero per forfait', '0F-1F' as GameResult],
          ['0F–0F', 'Doppio forfait, nessun punto', '0F-0F' as GameResult]
        ].map(([label, description, result]) => {
          const disabled =
            (result === '1F-0F' && whiteVacant) ||
            (result === '0F-1F' && blackVacant)

          return (
            <button
              key={String(label)}
              type="button"
              autoFocus={label === '1F–0F' && !disabled}
              disabled={disabled}
              onClick={() => select(result as GameResult)}
              className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-emerald-400/30 hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>
                <span className="numeric block text-sm text-slate-100">{label}</span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  {disabled ? 'Non valido: il lato vincitore è vacante' : description}
                </span>
              </span>
              <span className="numeric text-[10px] text-slate-600">
                {label === '1F–0F' ? '1' : label === '0F–1F' ? '2' : '3'}
              </span>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}

function LineupModal({
  match,
  boards,
  enforceBoardOrder,
  roundNumber,
  published,
  players,
  teams,
  onClose,
  onSubmit
}: {
  match: RoundMatchView
  boards: number
  enforceBoardOrder: boolean
  roundNumber: number
  published: boolean
  players: readonly PlayerRecord[]
  teams: RoundManagerState['participants']
  onClose: () => void
  onSubmit: (
    home: readonly (string | null)[],
    away: readonly (string | null)[],
    confirmCorrection: boolean
  ) => void
}): JSX.Element {
  const initial = extractLineups(match, boards)
  const [home, setHome] = useState<(string | null)[]>(initial.home)
  const [away, setAway] = useState<(string | null)[]>(initial.away)
  const [confirm, setConfirm] = useState(false)
  const [drag, setDrag] = useState<{
    side: 'HOME' | 'AWAY'
    index: number
  } | null>(null)
  const homeTeam = teams.find((team) => team.id === match.whiteEntityId)
  const awayTeam = teams.find((team) => team.id === match.blackEntityId)

  const roster = (teamId: string | null): PlayerRecord[] =>
    players
      .filter(
        (player) =>
          player.teamId === teamId &&
          player.rosterOrder !== null &&
          player.isActive &&
          !player.pausedRounds.includes(roundNumber)
      )
      .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))

  const homeRoster = roster(match.whiteEntityId)
  const awayRoster = roster(match.blackEntityId)

  const normalize = (
    lineup: readonly (string | null)[],
    source: readonly PlayerRecord[]
  ): (string | null)[] => {
    if (!enforceBoardOrder) {
      return [...lineup]
    }

    const byId = new Map(source.map((player) => [player.id, player]))
    const selected = lineup
      .filter((id): id is string => id !== null)
      .sort(
        (left, right) =>
          (byId.get(left)?.rosterOrder ?? 0) -
          (byId.get(right)?.rosterOrder ?? 0)
      )
    const result: (string | null)[] = [...selected]

    while (result.length < boards) {
      result.push(null)
    }

    return result
  }

  const update = (
    side: 'HOME' | 'AWAY',
    index: number,
    value: string | null
  ): void => {
    if (side === 'HOME') {
      const next = [...home]
      next[index] = value
      setHome(normalize(next, homeRoster))
      return
    }

    const next = [...away]
    next[index] = value
    setAway(normalize(next, awayRoster))
  }

  const swap = (side: 'HOME' | 'AWAY', index: number): void => {
    if (drag === null || drag.side !== side || drag.index === index) {
      setDrag(null)
      return
    }

    const list = side === 'HOME' ? [...home] : [...away]
    const from = list[drag.index] ?? null
    list[drag.index] = list[index] ?? null
    list[index] = from

    if (side === 'HOME') {
      setHome(list)
    } else {
      setAway(list)
    }

    setDrag(null)
  }

  const autoFill = (): void => {
    const fill = (source: readonly PlayerRecord[]): (string | null)[] => {
      const result: (string | null)[] = source
        .slice(0, boards)
        .map((player) => player.id)

      while (result.length < boards) {
        result.push(null)
      }

      return result
    }

    setHome(fill(homeRoster))
    setAway(fill(awayRoster))
  }

  const lineupEditor = (
    side: 'HOME' | 'AWAY',
    lineup: readonly (string | null)[],
    source: readonly PlayerRecord[]
  ): JSX.Element => (
    <div className="grid gap-1.5">
      {lineup.map((playerId, index) => {
        const selected = lineup.filter((id): id is string => id !== null)
        const boardNumber = index + 1
        const homeWhite = boardNumber % 2 === 1
        const color =
          side === 'HOME'
            ? homeWhite
              ? 'Bianco'
              : 'Nero'
            : homeWhite
              ? 'Nero'
              : 'Bianco'
        const available = source.filter(
          (player) => !selected.includes(player.id) || player.id === playerId
        )

        return (
          <div
            key={`${side}-${index}`}
            draggable={!enforceBoardOrder}
            onDragStart={() => setDrag({ side, index })}
            onDragOver={(event) => event.preventDefault()}
            onDrop={() => swap(side, index)}
            className="grid grid-cols-[30px_minmax(0,1fr)_56px] items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2 py-1.5"
          >
            <span className="numeric text-[10px] text-slate-500">{boardNumber}</span>
            <Select
              value={playerId ?? ''}
              onChange={(event) =>
                update(side, index, event.target.value === '' ? null : event.target.value)
              }
            >
              <option value="">Vacante / forfait</option>
              {available.map((player) => (
                <option key={player.id} value={player.id}>
                  {player.rosterOrder}. {player.lastName} {player.firstName}
                  {player.rosterOrder !== null && player.rosterOrder > boards
                    ? ' (riserva)'
                    : ''}
                </option>
              ))}
            </Select>
            <span className="text-[10px] text-slate-600">{color}</span>
          </div>
        )
      })}
    </div>
  )

  return (
    <Modal
      title={`Formazione · tavolo ${match.tableNumber}`}
      description={
        enforceBoardOrder
          ? 'I giocatori selezionati restano nell’ordine della formazione.'
          : 'Trascina una scacchiera sull’altra per scambiare i giocatori.'
      }
      onClose={onClose}
      wide
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="emerald">Casa · {homeTeam?.displayName ?? match.whiteName}</Badge>
          <Badge tone="sky">Ospite · {awayTeam?.displayName ?? match.blackName}</Badge>
          <Button variant="ghost" onClick={autoFill}>
            <ListOrdered size={13} />
            Riempi con i primi {boards}
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-slate-500">
              Casa
            </p>
            {lineupEditor('HOME', home, homeRoster)}
          </div>
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-slate-500">
              Ospite
            </p>
            {lineupEditor('AWAY', away, awayRoster)}
          </div>
        </div>

        {published ? (
          <Checkbox
            checked={confirm}
            onChange={setConfirm}
            label="Confermo la correzione dopo la pubblicazione"
            hint="La correzione crea una copia di sicurezza e ricalcola i risultati. Le scacchiere con giocatori cambiati tornano da giocare."
          />
        ) : null}

        {home.includes(null) || away.includes(null) ? (
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[11px] leading-4 text-amber-200">
            Le scacchiere senza giocatore diventano forfait.
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Annulla
          </Button>
          <Button
            variant="primary"
            disabled={published && !confirm}
            onClick={() => onSubmit(home, away, published && confirm)}
          >
            Salva formazione
          </Button>
        </div>
      </div>
    </Modal>
  )
}

function AvailabilityModal({
  state,
  onClose,
  onAction
}: {
  state: RoundManagerState
  onClose: () => void
  onAction: (input: AvailabilityInput) => void
}): JSX.Element {
  const [targetRound, setTargetRound] = useState(state.suggestedRoundNumber)
  const generated = state.rounds.find(
    (round) => round.roundNumber === targetRound && round.status !== 'DRAFT'
  )

  return (
    <Modal
      title="Disponibilità e ritiri"
      description="Le modifiche valgono per i turni futuri. Lo storico e i risultati già registrati non vengono cancellati."
      onClose={onClose}
      wide
    >
      <div className="grid gap-4">
        <Field label="Turno di riferimento">
          <Input
            type="number"
            min={1}
            value={targetRound}
            onChange={(event) =>
              setTargetRound(
                Math.max(1, Math.trunc(Number(event.target.value) || 1))
              )
            }
          />
        </Field>

        {generated === undefined ? null : (
          <p className="rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-2 text-[11px] leading-4 text-amber-200">
            Il turno {targetRound} è già {roundLabel(generated.status)}. Per cambiare la
            disponibilità di quel turno devi rigenerarlo, con una copia di sicurezza.
          </p>
        )}

        <div className="max-h-[52vh] overflow-auto rounded-xl border border-white/5">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead className="sticky top-0 bg-surface-900/95 text-[10px] uppercase tracking-[0.12em] text-slate-500">
              <tr>
                <th className="px-3 py-2">Partecipante</th>
                <th className="px-3 py-2">Stato</th>
                <th className="px-3 py-2">Pause</th>
                <th className="px-3 py-2 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {state.participants.map((participant) => {
                const paused = participant.pausedRounds.includes(targetRound)
                const retired = participant.isWithdrawn || !participant.isActive

                return (
                  <tr key={participant.id} className="bg-surface-950/20">
                    <td className="px-3 py-2 text-xs text-slate-200">
                      {participant.displayName}
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={retired ? 'rose' : paused ? 'amber' : 'emerald'}>
                        {retired ? 'Ritirato' : paused ? 'In pausa' : 'Disponibile'}
                      </Badge>
                    </td>
                    <td className="numeric px-3 py-2 text-[11px] text-slate-500">
                      {participant.pausedRounds.length === 0
                        ? '—'
                        : participant.pausedRounds.join(', ')}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          variant="ghost"
                          className="px-2 py-1 text-[10px]"
                          onClick={() =>
                            onAction({
                              entityId: participant.id,
                              action: paused ? 'UNPAUSE_ROUND' : 'PAUSE_ROUND',
                              roundNumber: targetRound
                            })
                          }
                        >
                          {paused ? <Play size={11} /> : <Pause size={11} />}
                          {paused ? 'Togli pausa' : 'Pausa'}
                        </Button>
                        <Button
                          variant="ghost"
                          className="px-2 py-1 text-[10px]"
                          onClick={() =>
                            onAction({
                              entityId: participant.id,
                              action: retired ? 'REACTIVATE' : 'WITHDRAW'
                            })
                          }
                        >
                          {retired ? <UserPlus size={11} /> : <UserMinus size={11} />}
                          {retired ? 'Riattiva' : 'Ritira'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  )
}

function MatchForfeitModal({
  match,
  onClose,
  onSelect
}: {
  match: RoundMatchView
  onClose: () => void
  onSelect: (winnerEntityId: string | null) => void
}): JSX.Element {
  return (
    <Modal
      title={`Forfait · tavolo ${match.tableNumber}`}
      description="Assegna il forfait a tutte le scacchiere dell’incontro e ricalcola punti incontro e punti scacchiere."
      onClose={onClose}
    >
      <div className="grid gap-2">
        <button
          type="button"
          autoFocus
          onClick={() => onSelect(match.whiteEntityId)}
          className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-emerald-400/30 hover:bg-emerald-400/10"
        >
          <span className="text-sm text-slate-100">{match.whiteName}</span>
          <Badge tone="emerald">vince</Badge>
        </button>
        {match.blackEntityId === null ? null : (
          <button
            type="button"
            onClick={() => onSelect(match.blackEntityId)}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-sky-400/30 hover:bg-sky-400/10"
          >
            <span className="text-sm text-slate-100">{match.blackName}</span>
            <Badge tone="sky">vince</Badge>
          </button>
        )}
        {match.blackEntityId === null ? null : (
          <button
            type="button"
            onClick={() => onSelect(null)}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-rose-400/30 hover:bg-rose-400/10"
          >
            <span className="text-sm text-slate-100">Doppio forfait</span>
            <span className="text-[11px] text-slate-500">0 punti per entrambi</span>
          </button>
        )}
      </div>
    </Modal>
  )
}

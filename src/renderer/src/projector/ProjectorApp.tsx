import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import type { GameResult, RoundMatchView, RoundStatus } from '@shared/domain'
import type {
  ProjectorScope,
  ProjectorSnapshot,
  ProjectorStandingRowView
} from '@shared/projector'
import {
  projectorEventNeedsReload,
  projectorScopesForEvent
} from '@shared/projector'
import { errorMessage } from '../lib/format'

interface ReloadJob {
  full: boolean
  scopes: Set<ProjectorScope>
}

function formatPoints(valueX2: number): string {
  if (valueX2 % 2 === 0) {
    return String(valueX2 / 2)
  }

  return (valueX2 / 2).toFixed(1)
}

function formatValue(value: number | null, scale: 1 | 2 | 4): string {
  if (value === null) {
    return '—'
  }

  if (scale === 1) {
    return String(value)
  }

  const points = value / scale
  return Number.isInteger(points) ? String(points) : points.toFixed(scale === 2 ? 1 : 2)
}

function resultLabel(result: GameResult | null): string {
  switch (result) {
    case '1-0':
      return '1–0'
    case '0-1':
      return '0–1'
    case '1/2-1/2':
      return '½–½'
    case '1F-0F':
      return '1F–0F'
    case '0F-1F':
      return '0F–1F'
    case '0F-0F':
      return '0F–0F'
    case 'BYE':
      return 'BYE'
    case 'PENDING':
    default:
      return '—'
  }
}

function byeLabel(match: RoundMatchView): string {
  switch (match.byeType) {
    case 'PAIRING_BYE':
      return 'Bye di abbinamento'
    case 'REQUESTED_BYE':
      return 'Bye richiesto'
    case 'SCHEDULED_BYE':
      return 'Bye programmato'
    case 'FORFEIT':
      return 'Forfait'
    default:
      return 'Bye'
  }
}

function roundStatusLabel(status: RoundStatus): string {
  if (status === 'DRAFT') return 'Bozza'
  if (status === 'PUBLISHED') return 'Pubblicato'
  return 'Completato'
}

function modeLabel(mode: 'INDIVIDUAL' | 'TEAM'): string {
  return mode === 'INDIVIDUAL' ? 'Individuale' : 'Squadre'
}

function pairingLabel(system: 'SWISS' | 'ROUND_ROBIN'): string {
  return system === 'SWISS' ? 'Svizzero' : 'Girone all’italiana'
}

function useViewportHeight(): number {
  const [height, setHeight] = useState(() => window.innerHeight)

  useEffect(() => {
    const onResize = (): void => setHeight(window.innerHeight)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return height
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (): void => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  return reduced
}

interface VirtualListProps<T> {
  readonly items: readonly T[]
  readonly scrollRef: RefObject<HTMLDivElement>
  readonly rowUnit: number
  readonly resetKey: string
  readonly ariaLabel: string
  readonly getKey: (item: T, index: number) => string
  readonly estimateHeight: (item: T, index: number) => number
  readonly renderItem: (item: T, index: number) => ReactNode
}

function VirtualList<T>({
  items,
  scrollRef,
  rowUnit,
  resetKey,
  ariaLabel,
  getKey,
  estimateHeight,
  renderItem
}: VirtualListProps<T>): JSX.Element {
  const [viewportHeight, setViewportHeight] = useState(600)
  const [scrollTop, setScrollTop] = useState(0)
  const frameRef = useRef(0)
  const latestTopRef = useRef(0)

  useEffect(() => {
    const element = scrollRef.current

    if (element === null) {
      return
    }

    const update = (): void => setViewportHeight(element.clientHeight || window.innerHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [scrollRef])

  useEffect(() => {
    const element = scrollRef.current

    if (element !== null) {
      element.scrollTop = 0
    }
    setScrollTop(0)
  }, [resetKey, scrollRef])

  useEffect(() => {
    return () => {
      if (frameRef.current !== 0) {
        cancelAnimationFrame(frameRef.current)
      }
    }
  }, [])

  const layout = useMemo(() => {
    const heights: number[] = new Array(items.length)
    const offsets: number[] = new Array(items.length)
    let total = 0

    for (let index = 0; index < items.length; index += 1) {
      offsets[index] = total
      const height = Math.max(1, Math.round(estimateHeight(items[index], index)))
      heights[index] = height
      total += height
    }

    return { heights, offsets, total }
  }, [items, estimateHeight])

  const overscan = rowUnit * 3
  let start = 0

  if (items.length > 0) {
    let low = 0
    let high = items.length - 1
    const threshold = scrollTop - overscan

    while (low < high) {
      const mid = Math.floor((low + high) / 2)

      if (layout.offsets[mid] + layout.heights[mid] < threshold) {
        low = mid + 1
      } else {
        high = mid
      }
    }
    start = low
  }

  let end = start
  const limit = scrollTop + viewportHeight + overscan

  while (end < items.length && layout.offsets[end] <= limit) {
    end += 1
  }
  end = Math.min(items.length, Math.max(end, start + 1))

  const visible: { index: number; item: T }[] = []

  for (let index = start; index < end && index < items.length; index += 1) {
    visible.push({ index, item: items[index] })
  }

  return (
    <div
      ref={scrollRef}
      className="virtual-scroll"
      role="list"
      aria-label={ariaLabel}
      tabIndex={0}
      onScroll={(event) => {
        latestTopRef.current = event.currentTarget.scrollTop

        if (frameRef.current !== 0) {
          return
        }

        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = 0
          setScrollTop(latestTopRef.current)
        })
      }}
    >
      <div className="virtual-inner" style={{ height: layout.total }}>
        {visible.map(({ index, item }) => (
          <div
            key={getKey(item, index)}
            className={`virtual-row ${index % 2 === 1 ? 'alt' : ''}`}
            style={{
              top: layout.offsets[index],
              height: layout.heights[index]
            }}
            role="listitem"
          >
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  )
}

export function ProjectorApp(): JSX.Element {
  const [snapshot, setSnapshot] = useState<ProjectorSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const snapshotRef = useRef<ProjectorSnapshot | null>(null)
  const queueRef = useRef<ReloadJob | null>(null)
  const runningRef = useRef(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const viewportHeight = useViewportHeight()
  const reducedMotion = usePrefersReducedMotion()
  const rowUnit = Math.max(44, Math.min(96, Math.round(viewportHeight / 15)))

  const commitSnapshot = useCallback((next: ProjectorSnapshot): void => {
    snapshotRef.current = next
    setSnapshot(next)
  }, [])

  const pump = useCallback(async (): Promise<void> => {
    if (runningRef.current) {
      return
    }

    runningRef.current = true

    try {
      while (queueRef.current !== null) {
        const job = queueRef.current
        queueRef.current = null
        setSyncing(true)

        try {
          const response = await window.arbiterProjector.getSnapshot(
            job.full ? {} : { scopes: [...job.scopes] }
          )

          if (!response.ok) {
            setError(response.error.message)
            continue
          }

          const data = response.data
          const current = snapshotRef.current

          if (job.full || data.tournamentId === null) {
            if (
              current !== null &&
              data.tournamentId !== null &&
              current.tournamentId === data.tournamentId &&
              data.revision < current.revision
            ) {
              continue
            }
            commitSnapshot(data)
          } else if (current === null || current.tournamentId !== data.tournamentId) {
            queueRef.current = { full: true, scopes: new Set() }
            continue
          } else if (data.revision < current.revision) {
            continue
          } else {
            commitSnapshot({
              tournamentId: data.tournamentId,
              revision: data.revision,
              state: data.state,
              tournament:
                data.tournament !== undefined ? data.tournament : current.tournament,
              rounds: data.rounds !== undefined ? data.rounds : current.rounds,
              pairings:
                data.pairings !== undefined ? data.pairings : current.pairings,
              standings:
                data.standings !== undefined ? data.standings : current.standings
            })
          }

          setError(null)
        } catch (loadError) {
          setError(errorMessage(loadError))
        } finally {
          setSyncing(false)
        }
      }
    } finally {
      runningRef.current = false
    }
  }, [commitSnapshot])

  const scheduleReload = useCallback(
    (full: boolean, scopes: readonly ProjectorScope[] = []): void => {
      if (full) {
        queueRef.current = { full: true, scopes: new Set() }
      } else if (scopes.length > 0) {
        const existing = queueRef.current

        if (existing === null) {
          queueRef.current = { full: false, scopes: new Set(scopes) }
        } else if (!existing.full) {
          for (const scope of scopes) {
            existing.scopes.add(scope)
          }
        }
      } else {
        return
      }

      void pump()
    },
    [pump]
  )

  useEffect(() => {
    const unsubscribeTournament = window.arbiterProjector.onTournamentUpdated((event) => {
      const current = snapshotRef.current
      const decision = projectorEventNeedsReload(event, current)

      if (decision === 'FULL') {
        scheduleReload(true)
      } else if (decision === 'PARTIAL') {
        const scopes = projectorScopesForEvent(event)
        scheduleReload(false, scopes ?? [])
      }
    })
    const unsubscribeProjector = window.arbiterProjector.onProjectorUpdated((event) => {
      const current = snapshotRef.current
      const previous = current?.state ?? null
      const selectionChanged =
        previous === null ||
        previous.view !== event.state.view ||
        previous.roundNumber !== event.state.roundNumber ||
        JSON.stringify(previous.filter) !== JSON.stringify(event.state.filter)

      if (current === null) {
        scheduleReload(true)
        return
      }

      if (!selectionChanged) {
        commitSnapshot({ ...current, state: event.state })
        return
      }

      // Selection changes are applied atomically with the reloaded scope so
      // the header and the rows never show two different selections.
      scheduleReload(false, event.state.view === 'PAIRINGS' ? ['PAIRINGS'] : ['STANDINGS'])
    })
    const onVisibility = (): void => {
      if (document.visibilityState === 'visible') {
        scheduleReload(true)
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    scheduleReload(true)

    return () => {
      unsubscribeTournament()
      unsubscribeProjector()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [commitSnapshot, scheduleReload])

  useEffect(() => {
    if (error === null) {
      return
    }

    const timer = window.setTimeout(() => scheduleReload(true), 3000)
    return () => window.clearTimeout(timer)
  }, [error, scheduleReload])

  const state = snapshot?.state ?? null
  const selectionKey = snapshot === null
    ? 'none'
    : [
        snapshot.tournamentId ?? 'no-tournament',
        state?.view ?? '',
        String(state?.roundNumber ?? 'auto'),
        JSON.stringify(state?.filter ?? null)
      ].join('|')

  useEffect(() => {
    const element = scrollRef.current

    if (
      element === null ||
      state === null ||
      !state.autoScroll ||
      reducedMotion
    ) {
      return
    }

    let frame = 0
    let last = performance.now()
    let hovering = false
    let resumeAt = 0
    let bottomReachedAt = 0

    const pause = (milliseconds: number): void => {
      resumeAt = performance.now() + milliseconds
      bottomReachedAt = 0
    }
    const onEnter = (): void => {
      hovering = true
    }
    const onLeave = (): void => {
      hovering = false
      pause(900)
    }
    const onInteract = (): void => pause(3500)

    element.addEventListener('pointerenter', onEnter)
    element.addEventListener('pointerleave', onLeave)
    element.addEventListener('wheel', onInteract, { passive: true })
    element.addEventListener('touchstart', onInteract, { passive: true })
    element.addEventListener('pointerdown', onInteract, { passive: true })
    window.addEventListener('keydown', onInteract)

    const step = (now: number): void => {
      const delta = Math.min(64, Math.max(0, now - last)) / 1000
      last = now

      if (!hovering && now >= resumeAt) {
        const maxScroll = element.scrollHeight - element.clientHeight

        if (maxScroll > 1) {
          if (element.scrollTop >= maxScroll - 0.5) {
            if (bottomReachedAt === 0) {
              bottomReachedAt = now
            } else if (now - bottomReachedAt > 1600) {
              element.scrollTop = 0
              bottomReachedAt = 0
            }
          } else {
            bottomReachedAt = 0
            element.scrollTop = Math.min(
              maxScroll,
              element.scrollTop + state.autoScrollSpeed * delta
            )
          }
        }
      }

      frame = requestAnimationFrame(step)
    }

    frame = requestAnimationFrame(step)

    return () => {
      cancelAnimationFrame(frame)
      element.removeEventListener('pointerenter', onEnter)
      element.removeEventListener('pointerleave', onLeave)
      element.removeEventListener('wheel', onInteract)
      element.removeEventListener('touchstart', onInteract)
      element.removeEventListener('pointerdown', onInteract)
      window.removeEventListener('keydown', onInteract)
    }
  }, [
    reducedMotion,
    selectionKey,
    state?.autoScroll,
    state?.autoScrollSpeed
  ])

  const matches = useMemo(() => {
    const list = snapshot?.pairings?.matches ?? []
    return [...list].sort((left, right) => left.tableNumber - right.tableNumber)
  }, [snapshot?.pairings])

  const standings = snapshot?.standings ?? null
  const tieBreaks = useMemo(() => {
    const first = standings?.rows[0]
    if (first !== undefined) {
      return first.tieBreaks.map((tieBreak) => tieBreak.code)
    }
    return snapshot?.tournament?.tieBreaks ?? []
  }, [standings, snapshot?.tournament])

  const rootStyle = {
    '--row-unit': `${rowUnit}px`,
    '--tie-count': String(Math.max(0, tieBreaks.length))
  } as CSSProperties
  const theme = state?.theme ?? 'dark'
  const tournament = snapshot?.tournament ?? null
  const pairings = snapshot?.pairings ?? null
  const isPairings = state?.view === 'PAIRINGS'

  const estimatePairingHeight = useCallback(
    (match: RoundMatchView): number => {
      if (match.blackName === null) {
        return rowUnit * 1.3
      }

      if (tournament?.mode === 'TEAM' && match.games.length > 0) {
        return rowUnit * (1.14 + 0.78 * match.games.length)
      }

      return rowUnit * 1.36
    },
    [rowUnit, tournament?.mode]
  )

  const estimateStandingHeight = useCallback((): number => rowUnit, [rowUnit])

  const renderPairing = (match: RoundMatchView): JSX.Element => {
    const isBye = match.blackName === null
    const isTeam = tournament?.mode === 'TEAM'

    return (
      <div className="pairing-row">
        <div className="pairing-table">
          <span className="label">Tavolo</span>
          <span className="number numeric">{match.tableNumber}</span>
        </div>
        <div className="pairing-main">
          {isBye ? (
            <div className="bye-row">
              <span className="bye-name">{match.whiteName}</span>
              <span className="bye-label">{byeLabel(match)}</span>
            </div>
          ) : isTeam && match.games.length > 0 ? (
            <div className="team-block">
              <div className="team-header">
                <span className="team-name">
                  <span className="side-label">Casa</span>
                  {match.whiteName}
                </span>
                <span className="team-score numeric">
                  {formatPoints(match.whiteMatchPointsX2)} –{' '}
                  {formatPoints(match.blackMatchPointsX2)}
                </span>
                <span className="team-name away">
                  <span className="side-label">Ospite</span>
                  {match.blackName}
                </span>
              </div>
              {match.games.map((game) => (
                <div className="board-row" key={game.boardNumber}>
                  <span className="board-number numeric">{game.boardNumber}</span>
                  <span className="board-player">
                    {game.whiteName ?? 'Vacante'}
                  </span>
                  <span
                    className={`board-result numeric ${
                      game.result === 'PENDING' ? 'pending' : ''
                    }`}
                  >
                    {resultLabel(game.result)}
                  </span>
                  <span className="board-player away">
                    {game.blackName ?? 'Vacante'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="pairing-versus">
              <span className="player-side">
                <span className="color-tag white" aria-label="Bianco">
                  B
                </span>
                {match.whiteName}
              </span>
              <span
                className={`result-box numeric ${
                  match.result === null || match.result === 'PENDING'
                    ? 'pending'
                    : 'accent'
                }`}
              >
                {isTeam
                  ? `${formatPoints(match.whiteMatchPointsX2)} – ${formatPoints(
                      match.blackMatchPointsX2
                    )}`
                  : resultLabel(match.result)}
              </span>
              <span className="player-side away">
                {match.blackName}
                <span className="color-tag black" aria-label="Nero">
                  N
                </span>
              </span>
            </div>
          )}
        </div>
      </div>
    )
  }

  const renderStanding = (row: ProjectorStandingRowView): JSX.Element => (
    <div className="standings-row">
      <span className="standings-rank numeric">
        {row.rank}
        {row.exAequo ? <span className="ex">=</span> : null}
      </span>
      <span className="standings-name">
        <span className="standings-tpn numeric">{row.tpn}</span>
        <span>{row.displayName}</span>
        {row.filterPosition !== null ? (
          <span className="standings-filter-tag numeric">
            #{row.filterPosition} filtro
          </span>
        ) : null}
      </span>
      <span className="standings-score numeric">{formatValue(row.scoreX2, 2)}</span>
      {row.tieBreaks.map((tieBreak) => (
        <span key={tieBreak.code} className="standings-tb numeric">
          {tieBreak.applicable ? formatValue(tieBreak.value, tieBreak.scale) : '—'}
        </span>
      ))}
    </div>
  )

  return (
    <div
      className={`projector-root theme-${theme}`}
      style={rootStyle}
      data-view={state?.view ?? 'NONE'}
      data-revision={snapshot?.revision ?? 0}
      data-theme={theme}
    >
      {snapshot === null && error !== null ? (
        <div className="projector-empty">
          <div className="projector-empty-inner">
            <span className="brand">ArbiterDesk Projector</span>
            <h1>Connessione al torneo…</h1>
            <p>In attesa dello snapshot locale dalla finestra principale.</p>
          </div>
        </div>
      ) : snapshot !== null && (snapshot.tournamentId === null || tournament === null) ? (
        <div className="projector-empty">
          <div className="projector-empty-inner">
            <span className="brand">ArbiterDesk Projector</span>
            <h1>Nessun torneo aperto</h1>
            <p>
              Apri un torneo nella finestra Admin e seleziona la vista da
              proiettare. Il projector si aggiorna automaticamente dopo ogni
              commit.
            </p>
          </div>
        </div>
      ) : snapshot !== null && tournament !== null && state !== null ? (
        <>
          <header className="projector-header">
            <div className="projector-header-left">
              <h1 className="projector-tournament">{tournament.name}</h1>
              <div className="projector-meta-row">
                <span className="projector-chip accent">
                  {modeLabel(tournament.mode)}
                </span>
                <span className="projector-chip">
                  {pairingLabel(tournament.pairingSystem)}
                </span>
                <span>rev. {snapshot.revision}</span>
              </div>
            </div>
            <div className="projector-header-right">
              <h2 className="projector-view-title">
                {isPairings
                  ? pairings === null
                    ? 'Abbinamenti'
                    : `Turno ${pairings.roundNumber}`
                  : 'Classifica'}
              </h2>
              <p className="projector-view-subtitle">
                {isPairings
                  ? pairings === null
                    ? 'Nessun turno generato'
                    : `${roundStatusLabel(pairings.status)} · ${
                        pairings.matches.length
                      } tavoli`
                  : `Fino al turno ${standings?.throughRound ?? '—'}`}
                {!isPairings && state.filter.kind !== 'ALL' ? (
                  <span className="projector-chip" style={{ marginLeft: '0.6em' }}>
                    {state.filterLabel}
                  </span>
                ) : null}
              </p>
            </div>
          </header>

          <main className="projector-body">
            {isPairings ? (
              pairings === null || matches.length === 0 ? (
                <div className="projector-empty">
                  <div className="projector-empty-inner">
                    <h1>Nessun abbinamento</h1>
                    <p>
                      Genera un turno dalla finestra Admin per mostrarlo sul
                      projector.
                    </p>
                  </div>
                </div>
              ) : (
                <VirtualList
                  key={`pairings-${selectionKey}`}
                  items={matches}
                  scrollRef={scrollRef}
                  rowUnit={rowUnit}
                  resetKey={selectionKey}
                  ariaLabel={`Abbinamenti turno ${pairings.roundNumber}`}
                  getKey={(match) => match.id}
                  estimateHeight={estimatePairingHeight}
                  renderItem={(match) => renderPairing(match)}
                />
              )
            ) : standings === null || standings.rows.length === 0 ? (
              <div className="projector-empty">
                <div className="projector-empty-inner">
                  <h1>Nessuna classifica</h1>
                  <p>
                    Pubblica un turno e inserisci i risultati per mostrare la
                    classifica.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="standings-head">
                  <span>{state.filter.kind === 'ALL' ? 'Pos.' : 'Pos. ass.'}</span>
                  <span>Partecipante</span>
                  <span>Punti</span>
                  {tieBreaks.map((code) => (
                    <span key={code}>{code}</span>
                  ))}
                </div>
                <VirtualList
                  key={`standings-${selectionKey}`}
                  items={standings.rows}
                  scrollRef={scrollRef}
                  rowUnit={rowUnit}
                  resetKey={selectionKey}
                  ariaLabel="Classifica"
                  getKey={(row) => row.entityId}
                  estimateHeight={estimateStandingHeight}
                  renderItem={(row) => renderStanding(row)}
                />
              </>
            )}
          </main>

          <footer className="projector-footer">
            <span>
              ArbiterDesk · visualizzazione sola lettura · dati locali
            </span>
            <span className="projector-footer-right">
              {state.autoScroll && reducedMotion ? (
                <span>Scorrimento automatico disattivato (prefers-reduced-motion)</span>
              ) : state.autoScroll ? (
                <span>Scorrimento automatico · {state.autoScrollSpeed} px/s</span>
              ) : null}
              {syncing ? <span>Sincronizzazione…</span> : null}
              {error !== null && snapshot !== null ? (
                <span>Riconnessione…</span>
              ) : null}
              {!isPairings && standings !== null && state.filter.kind !== 'ALL' ? (
                <span>
                  {standings.rows.length} di {standings.totalParticipants}
                </span>
              ) : null}
            </span>
          </footer>
        </>
      ) : (
        <div className="projector-empty">
          <div className="projector-empty-inner">
            <span className="brand">ArbiterDesk Projector</span>
            <h1>Caricamento…</h1>
          </div>
        </div>
      )}
    </div>
  )
}

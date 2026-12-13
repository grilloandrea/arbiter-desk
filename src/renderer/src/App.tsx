import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  Swords,
  WifiOff
} from 'lucide-react'
import type { AppPreferences, TournamentSnapshot } from '@shared/domain'
import type { HealthInfo } from '@shared/ipc'
import { errorMessage, unwrap } from './lib/format'
import { HomeDashboard } from './features/HomeDashboard'
import { Workspace } from './features/workspace/Workspace'
import { Button } from './components/ui'

type LoadState = 'loading' | 'ready' | 'error'

export function App(): JSX.Element {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [preferences, setPreferences] = useState<AppPreferences | null>(null)
  const [snapshot, setSnapshot] = useState<TournamentSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success'): void => {
    setNotice({ message, tone })
  }, [])

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const [nextHealth, nextPreferences, nextSnapshot] = await Promise.all([
        window.arbiterDesk.getHealth(),
        unwrap(await window.arbiterDesk.preferences.get()),
        unwrap(await window.arbiterDesk.tournament.getSnapshot())
      ])

      setHealth(nextHealth)
      setPreferences(nextPreferences)
      setSnapshot(nextSnapshot)
      setLoadState('ready')
      setError(null)
    } catch (refreshError) {
      setError(errorMessage(refreshError))
      setLoadState('error')
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const unsubscribe = window.arbiterDesk.onTournamentUpdated(() => {
      void refresh()
    })

    return unsubscribe
  }, [refresh])

  useEffect(() => {
    if (notice === null) {
      return
    }

    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  return (
    <div className="relative flex min-h-screen flex-col">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-0 h-px w-[70rem] -translate-x-1/2 bg-gradient-to-r from-transparent via-emerald-300/30 to-transparent" />
        <div className="absolute -left-40 top-40 h-80 w-80 rounded-full bg-emerald-500/5 blur-3xl" />
        <div className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-sky-500/5 blur-3xl" />
      </div>

      <header className="relative z-10 border-b border-white/5 bg-surface-950/75 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300 shadow-glow">
              <Swords aria-hidden="true" size={20} strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">ArbiterDesk</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                Offline tournament operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-white/5 bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-400 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              100% offline
            </span>
            <span className="hidden items-center gap-1.5 rounded-full border border-white/5 bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-400 md:flex">
              <HardDrive size={12} />
              {snapshot === null ? 'nessun torneo aperto' : snapshot.tournament.name}
            </span>
            <span className="numeric rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[11px] text-emerald-300">
              v{health?.appVersion ?? '0.1.0'}
            </span>
            <Button
              variant="ghost"
              className="px-2.5 py-1.5"
              onClick={() => void refresh()}
              aria-label="Aggiorna dati"
            >
              <RefreshCw size={14} className={loadState === 'loading' ? 'animate-spin' : undefined} />
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-6 py-7">
        {loadState === 'error' && error !== null ? (
          <div className="mb-5 rounded-2xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
            Impossibile leggere lo stato dell’applicazione: {error}
          </div>
        ) : null}

        {loadState === 'loading' && snapshot === null ? (
          <div className="grid place-items-center rounded-3xl border border-white/5 bg-white/[0.02] px-6 py-24">
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <RefreshCw size={18} className="animate-spin" />
              Caricamento ambiente locale…
            </div>
          </div>
        ) : snapshot === null ? (
          <HomeDashboard
            health={health}
            preferences={preferences}
            onSnapshot={setSnapshot}
            onRefresh={refresh}
          />
        ) : (
          <Workspace
            snapshot={snapshot}
            refresh={refresh}
            notify={notify}
            onClosed={() => {
              setSnapshot(null)
              void refresh()
            }}
          />
        )}
      </main>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 px-6 py-4 text-[10px] text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5">
            <WifiOff size={11} />
            Nessuna chiamata remota. Database SQLite locale, WAL, synchronous FULL.
          </p>
          <p className="numeric flex items-center gap-1.5">
            <Database size={11} />
            {snapshot?.filePath ?? 'nessun file aperto'}
          </p>
        </div>
      </footer>

      {notice === null ? null : (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[60] flex max-w-md items-start gap-2 rounded-2xl border px-4 py-3 text-xs leading-5 shadow-glow ${
            notice.tone === 'error'
              ? 'border-rose-400/30 bg-rose-950/95 text-rose-100'
              : 'border-emerald-400/30 bg-emerald-950/95 text-emerald-100'
          }`}
        >
          {notice.tone === 'error' ? (
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
          )}
          {notice.message}
          <button
            type="button"
            className="ml-2 text-current/60 hover:text-current"
            onClick={() => setNotice(null)}
            aria-label="Chiudi notifica"
          >
            ×
          </button>
        </div>
      )}
    </div>
  )
}

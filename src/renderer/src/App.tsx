import { useEffect, useState } from 'react'
import { BookOpen, Info, RefreshCw, Swords } from 'lucide-react'
import type { AppPreferences, TournamentSnapshot } from '@shared/domain'
import type { HealthInfo } from '@shared/ipc'
import { ErrorAlert } from './components/feedback'
import { TechnicalInfoModal } from './components/TechnicalInfoModal'
import { UserGuide } from './components/UserGuide'
import { HomeDashboard } from './features/HomeDashboard'
import { Workspace } from './features/workspace/Workspace'
import { Button } from './components/ui'
import { unwrap } from './lib/format'

type LoadState = 'loading' | 'ready' | 'error'

export function App(): JSX.Element {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [health, setHealth] = useState<HealthInfo | null>(null)
  const [preferences, setPreferences] = useState<AppPreferences | null>(null)
  const [snapshot, setSnapshot] = useState<TournamentSnapshot | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [technicalOpen, setTechnicalOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [notice, setNotice] = useState<{ message: string; tone: 'success' | 'error' } | null>(null)

  const notify = (message: string, tone: 'success' | 'error' = 'success'): void => {
    setNotice({ message, tone })
  }

  const refresh = async (): Promise<void> => {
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
      setError(refreshError)
      setLoadState('error')
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  useEffect(() => {
    const unsubscribe = window.arbiterDesk.onTournamentUpdated(() => {
      void refresh()
    })

    return unsubscribe
  }, [])

  useEffect(() => {
    if (notice === null) {
      return
    }

    const timer = window.setTimeout(() => setNotice(null), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.key !== 'F1') {
        return
      }

      const target = event.target

      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      if (guideOpen) {
        event.preventDefault()
        setGuideOpen(false)
        return
      }

      if (document.querySelector('[role="dialog"]') !== null) {
        return
      }

      event.preventDefault()
      setGuideOpen(true)
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [guideOpen])

  return (
    <div className="relative flex min-h-screen flex-col">
      <header className="relative z-10 border-b border-white/5 bg-surface-950/75 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300">
              <Swords aria-hidden="true" size={20} strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">ArbiterDesk</p>
              <p className="text-[11px] text-slate-500">Gestione tornei di scacchi</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
              {snapshot === null ? 'Nessun torneo aperto' : snapshot.tournament.name}
            </span>
            <Button
              variant="ghost"
              className="px-2.5 py-1.5"
              onClick={() => void refresh()}
              aria-label="Aggiorna i dati"
              title="Aggiorna i dati"
            >
              <RefreshCw size={14} />
            </Button>
            <Button
              variant="ghost"
              className="px-2.5 py-1.5"
              onClick={() => setGuideOpen(true)}
              aria-label="Manuale utente"
              title="Manuale utente (F1)"
            >
              <BookOpen size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Manuale utente</span>
            </Button>
            <Button
              variant="ghost"
              className="px-2.5 py-1.5"
              onClick={() => setTechnicalOpen(true)}
              aria-label="Info tecniche"
              title="Info tecniche"
            >
              <Info size={15} />
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-7xl flex-1 px-6 py-7">
        {loadState === 'error' && error !== null ? (
          <ErrorAlert error={error} className="mb-5" />
        ) : null}

        {loadState === 'loading' && snapshot === null ? (
          <div className="grid place-items-center rounded-2xl border border-white/5 bg-white/[0.02] px-6 py-24">
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <RefreshCw size={18} className="animate-spin" />
              Caricamento…
            </div>
          </div>
        ) : snapshot === null ? (
          <HomeDashboard
            preferences={preferences}
            onSnapshot={setSnapshot}
            onRefresh={refresh}
            onOpenTechnical={() => setTechnicalOpen(true)}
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

      {notice === null ? null : (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[60] flex max-w-md items-start gap-2 rounded-2xl border px-4 py-3 text-xs leading-5 shadow-glow ${
            notice.tone === 'error'
              ? 'border-rose-400/30 bg-rose-950/95 text-rose-100'
              : 'border-emerald-400/30 bg-emerald-950/95 text-emerald-100'
          }`}
        >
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

      {guideOpen ? <UserGuide onClose={() => setGuideOpen(false)} /> : null}

      {technicalOpen ? (
        <TechnicalInfoModal
          health={health}
          snapshot={snapshot}
          onClose={() => setTechnicalOpen(false)}
        />
      ) : null}
    </div>
  )
}

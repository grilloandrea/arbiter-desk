import { useCallback, useEffect, useState } from 'react'
import {
  BadgeCheck,
  CheckCircle2,
  Cpu,
  Database,
  HardDrive,
  KeyRound,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Swords,
  Type,
  WifiOff
} from 'lucide-react'
import type { HealthInfo } from '@shared/ipc'
import { formatPoints } from '@shared/points'

type HealthState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly health: HealthInfo }
  | { readonly status: 'error'; readonly message: string }

const PLATFORM_LABELS: Record<string, string> = {
  win32: 'Windows',
  darwin: 'macOS',
  linux: 'Linux'
}

function platformLabel(platform: string): string {
  return PLATFORM_LABELS[platform] ?? platform
}

function RuntimeValue({ value, loading }: { value: string; loading: boolean }): JSX.Element {
  if (loading) {
    return <span className="text-slate-500">verifica…</span>
  }

  return <span className="numeric text-slate-100">{value}</span>
}

export function App(): JSX.Element {
  const [healthState, setHealthState] = useState<HealthState>({ status: 'loading' })

  const loadHealth = useCallback(async (): Promise<void> => {
    setHealthState({ status: 'loading' })

    try {
      const health = await window.arbiterDesk.getHealth()
      setHealthState({ status: 'ready', health })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Errore IPC sconosciuto'
      setHealthState({ status: 'error', message })
    }
  }, [])

  useEffect(() => {
    void loadHealth()
  }, [loadHealth])

  const isLoading = healthState.status === 'loading'
  const health = healthState.status === 'ready' ? healthState.health : null
  const databaseState = health?.database.state ?? 'closed'

  return (
    <div className="relative flex min-h-screen flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute left-1/2 top-0 h-px w-[70rem] -translate-x-1/2 bg-gradient-to-r from-transparent via-emerald-300/30 to-transparent" />
        <div className="absolute -left-40 top-40 h-80 w-80 rounded-full bg-emerald-500/5 blur-3xl" />
        <div className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-sky-500/5 blur-3xl" />
      </div>

      <header className="relative z-10 border-b border-white/5 bg-surface-950/70 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-6 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300 shadow-glow">
              <Swords aria-hidden="true" size={20} strokeWidth={1.8} />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">ArbiterDesk</p>
              <p className="text-[11px] uppercase tracking-[0.18em] text-slate-500">
                Offline tournament operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-white/5 bg-white/[0.03] px-3 py-1.5 text-[11px] text-slate-400 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              100% offline
            </span>
            <span className="numeric rounded-full border border-emerald-400/20 bg-emerald-400/[0.07] px-3 py-1.5 text-[11px] text-emerald-300">
              v{health?.appVersion ?? '0.1.0'}
            </span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <section className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-8 shadow-glow sm:p-10">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.16em] text-emerald-300">
                <BadgeCheck aria-hidden="true" size={14} />
                Step 1 di 7
              </span>
              <span className="text-xs text-slate-500">ArbiterDesk — Setup completato</span>
            </div>

            <h1 className="mt-6 max-w-xl text-balance text-4xl font-semibold leading-[1.08] tracking-[-0.035em] text-white sm:text-5xl">
              Fondamenta pronte per il torneo.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-7 text-slate-400">
              Un’applicazione desktop locale per gestire tornei individuali e a squadre,
              costruita per funzionare in sala torneo senza rete, senza CDN e senza
              dipendenze da servizi esterni.
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {[
                { label: 'Runtime', value: 'Electron', icon: Cpu },
                { label: 'Interfaccia', value: 'React 18', icon: Monitor },
                { label: 'Dati locali', value: 'SQLite', icon: Database }
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border border-white/5 bg-surface-900/70 p-4"
                >
                  <item.icon
                    aria-hidden="true"
                    size={17}
                    strokeWidth={1.7}
                    className="text-slate-500"
                  />
                  <p className="mt-3 text-[10px] uppercase tracking-[0.16em] text-slate-600">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-medium text-slate-200">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="mt-8 flex items-start gap-3 rounded-2xl border border-emerald-400/10 bg-emerald-400/[0.045] p-4">
              <ShieldCheck
                aria-hidden="true"
                size={18}
                strokeWidth={1.8}
                className="mt-0.5 shrink-0 text-emerald-300"
              />
              <div>
                <p className="text-sm font-medium text-emerald-100">Perimetro di rete chiuso</p>
                <p className="mt-1 text-xs leading-5 text-emerald-200/60">
                  Le richieste HTTP, HTTPS e WebSocket remote vengono bloccate a livello di
                  sessione Electron. In produzione la CSP usa <span className="numeric">connect-src 'none'</span>.
                </p>
              </div>
            </div>
          </div>

          <aside className="flex flex-col rounded-3xl border border-white/10 bg-surface-900/80 p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                  Runtime verificato
                </p>
                <h2 className="mt-1 text-lg font-semibold tracking-tight text-white">
                  Stato locale
                </h2>
              </div>
              <button
                type="button"
                onClick={() => void loadHealth()}
                disabled={isLoading}
                className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-wait disabled:opacity-50"
              >
                <RefreshCw
                  aria-hidden="true"
                  size={13}
                  className={isLoading ? 'animate-spin' : undefined}
                />
                Verifica
              </button>
            </div>

            <div className="mt-6 divide-y divide-white/5 rounded-2xl border border-white/5 bg-surface-950/55">
              {[
                { label: 'Applicazione', value: health?.appVersion ?? '—' },
                { label: 'Electron', value: health?.electronVersion ?? '—' },
                { label: 'Chromium', value: health?.chromeVersion ?? '—' },
                { label: 'Node', value: health?.nodeVersion ?? '—' },
                { label: 'Piattaforma', value: health ? platformLabel(health.platform) : '—' }
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-4 px-4 py-3">
                  <span className="text-xs text-slate-500">{row.label}</span>
                  <RuntimeValue value={row.value} loading={isLoading} />
                </div>
              ))}
            </div>

            <div className="mt-4 grid gap-2">
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <HardDrive aria-hidden="true" size={14} className="text-slate-600" />
                  Database torneo
                </span>
                <span
                  className={
                    databaseState === 'open'
                      ? 'numeric text-xs text-emerald-300'
                      : 'numeric text-xs text-slate-300'
                  }
                >
                  {databaseState === 'open' ? 'aperto' : 'chiuso'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-4 py-3">
                <span className="flex items-center gap-2 text-xs text-slate-400">
                  <KeyRound aria-hidden="true" size={14} className="text-slate-600" />
                  Preload bridge
                </span>
                <span className="numeric text-xs text-emerald-300">
                  {healthState.status === 'ready' ? 'attivo' : 'in attesa'}
                </span>
              </div>
            </div>

            {healthState.status === 'error' ? (
              <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-xs leading-5 text-rose-200">
                Health check non disponibile: {healthState.message}
              </p>
            ) : null}

            <p className="mt-auto pt-5 text-[11px] leading-5 text-slate-600">
              Nessun database viene creato all’avvio. La connessione SQLite verrà aperta
              on-demand quando si caricherà un torneo.
            </p>
          </aside>
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            {
              icon: WifiOff,
              title: 'Offline per costruzione',
              body: 'Font, icone e asset sono bundlati. Nessun aggiornamento automatico né telemetria.'
            },
            {
              icon: Database,
              title: 'Dati sotto controllo',
              body: 'Un file SQLite per torneo, WAL attivo e sincronizzazione FULL per la massima durabilità.'
            },
            {
              icon: KeyRound,
              title: 'Confine IPC esplicito',
              body: 'Context isolation e sandbox attivi. Il renderer vede solo un’API tipizzata e ristretta.'
            }
          ].map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-white/5 bg-white/[0.025] p-5"
            >
              <item.icon
                aria-hidden="true"
                size={18}
                strokeWidth={1.7}
                className="text-emerald-300/80"
              />
              <h3 className="mt-4 text-sm font-semibold text-slate-100">{item.title}</h3>
              <p className="mt-2 text-xs leading-5 text-slate-500">{item.body}</p>
            </article>
          ))}
        </section>

        <section className="mt-6 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-2xl border border-white/5 bg-surface-900/60 p-5">
            <div className="flex items-center gap-2">
              <Type aria-hidden="true" size={16} className="text-slate-500" />
              <h2 className="text-sm font-semibold text-slate-200">Numeri allineati</h2>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Inter per l’interfaccia, JetBrains Mono con <span className="numeric">tabular-nums</span> per
              punteggi, spareggi e colonne numeriche.
            </p>
            <div className="mt-5 overflow-hidden rounded-xl border border-white/5">
              <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-white/5 bg-white/[0.025] px-4 py-2 text-[10px] uppercase tracking-[0.14em] text-slate-600">
                <span>Voce dimostrativa</span>
                <span>Valore</span>
              </div>
              {[
                { label: 'Punti scacchiera', value: formatPoints(7) },
                { label: 'Buchholz Cut 1', value: formatPoints(36) },
                { label: 'Elo medio', value: '1.842' }
              ].map((row) => (
                <div
                  key={row.label}
                  className="grid grid-cols-[1fr_auto] gap-4 border-b border-white/5 px-4 py-2.5 last:border-b-0"
                >
                  <span className="text-xs text-slate-400">{row.label}</span>
                  <span className="numeric text-right text-xs text-slate-200">{row.value}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-white/5 bg-surface-900/60 p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 aria-hidden="true" size={16} className="text-emerald-300" />
                <h2 className="text-sm font-semibold text-slate-200">Checklist fondamenta</h2>
              </div>
              <span className="numeric text-[11px] text-slate-500">1 / 7</span>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {[
                'Repo Git e GitHub',
                'Electron + Vite + React',
                'Tailwind e font locali',
                'SQLite nativo configurato',
                'IPC con contextBridge',
                'Vitest operativo',
                'AGENTS.md e documentazione',
                'Build riproducibile'
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px] text-slate-400"
                >
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/90" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-5 text-[11px] text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>ArbiterDesk · fondazioni offline-first per tornei di scacchi</p>
          <p className="numeric">SQLite · WAL · FULL sync</p>
        </div>
      </footer>
    </div>
  )
}

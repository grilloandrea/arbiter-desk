import {
  ArchiveRestore,
  CalendarDays,
  Copy,
  Database,
  FileJson,
  FolderOpen,
  Plus,
  ShieldCheck,
  Sparkles,
  Users
} from 'lucide-react'
import { useState } from 'react'
import type {
  AppPreferences,
  TournamentSettingsInput,
  TournamentSnapshot
} from '@shared/domain'
import type { HealthInfo } from '@shared/ipc'
import { errorMessage, formatDate, modeLabel, statusLabel, unwrap } from '../lib/format'
import { TournamentForm } from '../components/TournamentForm'
import { Badge, Button, EmptyState, Modal, Panel } from '../components/ui'

function statusTone(status: string): 'neutral' | 'emerald' | 'sky' {
  if (status === 'ACTIVE') return 'emerald'
  if (status === 'COMPLETED') return 'sky'
  return 'neutral'
}

export function HomeDashboard({
  health,
  preferences,
  onSnapshot,
  onRefresh
}: {
  health: HealthInfo | null
  preferences: AppPreferences | null
  onSnapshot: (snapshot: TournamentSnapshot) => void
  onRefresh: () => Promise<void>
}): JSX.Element {
  const [creating, setCreating] = useState(false)
  const [initialSettings, setInitialSettings] = useState<TournamentSettingsInput | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      await task()
    } catch (taskError) {
      setError(errorMessage(taskError))
    } finally {
      setBusy(false)
    }
  }

  const openCreate = (source?: TournamentSettingsInput): void => {
    setInitialSettings(source)
    setCreating(true)
    setError(null)
    setNotice(null)
  }

  const duplicate = async (recentId: string): Promise<void> => {
    await run(async () => {
      const settings = unwrap(
        await window.arbiterDesk.tournament.readSettings(recentId)
      )
      openCreate({ ...settings, name: `${settings.name} — copia` })
    })
  }

  const openRecent = async (recentId: string): Promise<void> => {
    await run(async () => {
      const snapshot = unwrap(await window.arbiterDesk.tournament.openRecent(recentId))

      if (snapshot !== null) {
        onSnapshot(snapshot)
      }

      await onRefresh()
    })
  }

  const openDialog = async (): Promise<void> => {
    await run(async () => {
      const snapshot = unwrap(await window.arbiterDesk.tournament.openDialog())

      if (snapshot !== null) {
        onSnapshot(snapshot)
      }

      await onRefresh()
    })
  }

  const importDatabase = async (): Promise<void> => {
    await run(async () => {
      const snapshot = unwrap(await window.arbiterDesk.files.importDatabase())

      if (snapshot !== null) {
        onSnapshot(snapshot)
        setNotice('Database importato e aperto.')
      }

      await onRefresh()
    })
  }

  const importJson = async (): Promise<void> => {
    await run(async () => {
      const snapshot = unwrap(await window.arbiterDesk.files.importJson())

      if (snapshot !== null) {
        onSnapshot(snapshot)
        setNotice('Torneo importato da JSON.')
      }

      await onRefresh()
    })
  }

  const recents = preferences?.recentTournaments ?? []

  return (
    <div className="grid gap-6">
      <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="relative overflow-hidden p-7 sm:p-9">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />
          <div className="relative">
            <Badge tone="emerald">
              <Sparkles size={12} />
              Offline workspace
            </Badge>
            <h1 className="mt-5 max-w-2xl text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-white">
              Il torneo parte da qui.
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-6 text-slate-400">
              Crea un torneo individuale o a squadre, importa l’iscrizione da CSV/XLSX e tieni
              sotto controllo il file SQLite locale. Nessun servizio remoto, nessun dato fuori
              dal computer.
            </p>

            <div className="mt-7 flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => openCreate()} disabled={busy}>
                <Plus size={15} />
                Nuovo torneo
              </Button>
              <Button onClick={() => void openDialog()} disabled={busy}>
                <FolderOpen size={15} />
                Apri file .db
              </Button>
              <Button onClick={() => void importDatabase()} disabled={busy}>
                <Database size={15} />
                Importa .db
              </Button>
              <Button onClick={() => void importJson()} disabled={busy}>
                <FileJson size={15} />
                Importa JSON
              </Button>
            </div>

            {error === null ? null : (
              <p role="alert" className="mt-5 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
                {error}
              </p>
            )}
            {notice === null ? null : (
              <p className="mt-5 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-xs leading-5 text-emerald-200">
                {notice}
              </p>
            )}
          </div>
        </Panel>

        <Panel className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">
                Ambiente locale
              </p>
              <h2 className="mt-1 text-lg font-semibold text-white">Pronto all’uso</h2>
            </div>
            <ShieldCheck className="text-emerald-300" size={20} />
          </div>
          <div className="mt-5 grid gap-2">
            {[
              { label: 'Applicazione', value: health?.appVersion ?? '—' },
              { label: 'Electron', value: health?.electronVersion ?? '—' },
              { label: 'SQLite', value: health?.database.state === 'open' ? 'aperto' : 'on demand' },
              { label: 'Modalità', value: health?.offline === true ? '100% offline' : '—' }
            ].map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-950/45 px-4 py-2.5"
              >
                <span className="text-xs text-slate-500">{row.label}</span>
                <span className="numeric text-xs text-slate-200">{row.value}</span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-[11px] leading-5 text-slate-600">
            I file recenti e le preferenze applicative sono salvati in <span className="numeric">userData</span>.
            Ogni torneo resta un singolo file SQLite copiabile.
          </p>
        </Panel>
      </section>

      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">Recenti</p>
            <h2 className="mt-1 text-lg font-semibold text-white">Tornei sul computer</h2>
          </div>
          <Button variant="ghost" onClick={() => void onRefresh()} disabled={busy}>
            Aggiorna elenco
          </Button>
        </div>

        <div className="mt-5">
          {recents.length === 0 ? (
            <EmptyState
              icon={<ArchiveRestore size={30} strokeWidth={1.5} />}
              title="Nessun torneo recente"
              body="Crea un nuovo torneo oppure apri un file .db esistente. I tornei aperti finora compariranno qui."
              action={
                <Button variant="primary" onClick={() => openCreate()}>
                  <Plus size={15} />
                  Crea il primo torneo
                </Button>
              }
            />
          ) : (
            <div className="grid gap-3">
              {recents.map((recent) => (
                <div
                  key={recent.id}
                  className="flex flex-wrap items-center gap-4 rounded-2xl border border-white/5 bg-surface-950/40 px-4 py-3.5"
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-white/5 bg-white/[0.03]">
                    {recent.mode === 'TEAM' ? (
                      <Users size={18} className="text-sky-300" />
                    ) : (
                      <CalendarDays size={18} className="text-emerald-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-100">{recent.name}</p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-600">
                      {modeLabel(recent.mode)} · {recent.fileName} · {formatDate(recent.openedAt)}
                    </p>
                  </div>
                  <Badge tone={statusTone(recent.status)}>{statusLabel(recent.status)}</Badge>
                  {recent.missing ? (
                    <Badge tone="rose">File mancante</Badge>
                  ) : null}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="primary"
                      onClick={() => void openRecent(recent.id)}
                      disabled={busy || recent.missing}
                    >
                      Apri
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => void duplicate(recent.id)}
                      disabled={busy || recent.missing}
                      title="Duplica solo le impostazioni in un nuovo file"
                    >
                      <Copy size={14} />
                      Duplica impostazioni
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>

      {creating ? (
        <Modal
          title="Nuovo torneo"
          description="Scegli il formato, le regole di punteggio e l’ordine degli spareggi. Il file .db verrà creato con un dialogo nativo."
          onClose={() => setCreating(false)}
          wide
        >
          <TournamentForm
            initial={initialSettings}
            submitLabel="Crea torneo"
            onCancel={() => setCreating(false)}
            onSubmit={async (settings) => {
              const snapshot = unwrap(await window.arbiterDesk.tournament.create(settings))

              if (snapshot === null) {
                return
              }

              onSnapshot(snapshot)
              setCreating(false)
              await onRefresh()
            }}
          />
        </Modal>
      ) : null}
    </div>
  )
}

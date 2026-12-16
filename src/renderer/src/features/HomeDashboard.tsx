import { ArchiveRestore, CalendarDays, Copy, FileJson, FolderOpen, Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import type {
  AppPreferences,
  TournamentSettingsInput,
  TournamentSnapshot
} from '@shared/domain'
import { formatDate, modeLabel, statusLabel, unwrap } from '../lib/format'
import { TournamentForm } from '../components/TournamentForm'
import { Badge, Button, EmptyState, Modal, Panel } from '../components/ui'
import { ErrorAlert } from '../components/feedback'

function statusTone(status: string): 'neutral' | 'emerald' | 'sky' {
  if (status === 'ACTIVE') return 'emerald'
  if (status === 'COMPLETED') return 'sky'
  return 'neutral'
}

export function HomeDashboard({
  preferences,
  onSnapshot,
  onRefresh,
  onOpenTechnical
}: {
  preferences: AppPreferences | null
  onSnapshot: (snapshot: TournamentSnapshot) => void
  onRefresh: () => Promise<void>
  onOpenTechnical: () => void
}): JSX.Element {
  const [creating, setCreating] = useState(false)
  const [initialSettings, setInitialSettings] = useState<TournamentSettingsInput | undefined>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    setNotice(null)

    try {
      await task()
    } catch (taskError) {
      setError(taskError)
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
      const settings = unwrap(await window.arbiterDesk.tournament.readSettings(recentId))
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

  const removeRecent = async (recentId: string): Promise<void> => {
    if (
      !window.confirm('Rimuovere il torneo dai recenti? Il file non viene eliminato.')
    ) {
      return
    }

    await run(async () => {
      const result = unwrap(await window.arbiterDesk.preferences.removeRecent(recentId))
      await onRefresh()

      if (result.removed) {
        setNotice('Torneo rimosso dai recenti.')
      }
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
        setNotice('Torneo importato.')
      }

      await onRefresh()
    })
  }

  const importJson = async (): Promise<void> => {
    await run(async () => {
      const snapshot = unwrap(await window.arbiterDesk.files.importJson())

      if (snapshot !== null) {
        onSnapshot(snapshot)
        setNotice('Torneo importato.')
      }

      await onRefresh()
    })
  }

  const recents = preferences?.recentTournaments ?? []

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">Tornei</h1>
            <p className="mt-1 text-xs text-slate-500">I dati restano su questo computer.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" onClick={() => openCreate()} disabled={busy}>
              <Plus size={15} />
              Nuovo torneo
            </Button>
            <Button onClick={() => void openDialog()} disabled={busy}>
              <FolderOpen size={15} />
              Apri torneo…
            </Button>
            <Button onClick={() => void importDatabase()} disabled={busy}>
              <FileJson size={15} />
              Importa torneo…
            </Button>
          </div>
        </div>

        {error === null ? null : <ErrorAlert error={error} className="mt-4" />}
        {notice === null ? null : (
          <p className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-xs leading-5 text-emerald-200">
            {notice}
          </p>
        )}
      </Panel>

      <Panel className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-tight text-white">Tornei recenti</h2>
          <Button variant="ghost" onClick={() => void onRefresh()} disabled={busy}>
            Aggiorna
          </Button>
        </div>

        <div className="mt-4">
          {recents.length === 0 ? (
            <EmptyState
              icon={<ArchiveRestore size={30} strokeWidth={1.5} />}
              title="Nessun torneo recente"
              body="Crea un nuovo torneo oppure apri un file esistente. I tornei aperti compariranno qui."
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
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {modeLabel(recent.mode)} · {recent.fileName} · {formatDate(recent.openedAt)}
                    </p>
                  </div>
                  <Badge tone={statusTone(recent.status)}>{statusLabel(recent.status)}</Badge>
                  {recent.missing ? <Badge tone="rose">File mancante</Badge> : null}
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
                      title="Crea un nuovo torneo con le stesse impostazioni"
                    >
                      <Copy size={14} />
                      Duplica
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void removeRecent(recent.id)}
                      disabled={busy}
                      title="Rimuove il torneo solo da questo elenco"
                    >
                      <Trash2 size={14} />
                      Rimuovi dai recenti
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <button
            type="button"
            onClick={onOpenTechnical}
            className="underline decoration-white/20 underline-offset-2 hover:text-slate-300"
          >
            Info tecniche
          </button>
          <span>· Importa anche iscritti da CSV/XLSX dalla scheda Iscritti.</span>
          <button
            type="button"
            onClick={() => void importJson()}
            disabled={busy}
            className="underline decoration-white/20 underline-offset-2 hover:text-slate-300 disabled:opacity-40"
          >
            Importa da JSON
          </button>
        </div>
      </Panel>

      {creating ? (
        <Modal
          title="Nuovo torneo"
          description="Scegli formato, punteggio e spareggi. Il file verrà salvato sul computer."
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

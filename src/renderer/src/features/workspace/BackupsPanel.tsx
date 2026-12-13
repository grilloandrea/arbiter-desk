import {
  Archive,
  Database,
  Download,
  FileJson,
  HardDriveDownload,
  RefreshCw,
  ShieldCheck,
  Upload
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { BackupFile } from '@shared/domain'
import { errorMessage, formatBytes, formatDate, unwrap } from '../../lib/format'
import { Badge, Button, EmptyState, Panel, SectionTitle } from '../../components/ui'
import { useWorkspace } from './workspaceContext'

export function BackupsPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [backups, setBackups] = useState<readonly BackupFile[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (): Promise<void> => {
    try {
      const list = unwrap(await window.arbiterDesk.backups.list())
      setBackups(list)
      setError(null)
    } catch (loadError) {
      setError(errorMessage(loadError))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, snapshot.tournament.revision])

  const run = async (task: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)

    try {
      await task()
      await refresh()
      await load()
    } catch (taskError) {
      setError(errorMessage(taskError))
    } finally {
      setBusy(false)
    }
  }

  const createBackup = async (): Promise<void> => {
    await run(async () => {
      const backup = unwrap(
        await window.arbiterDesk.backups.create({ reason: 'MANUAL' })
      )
      notify(`Snapshot creato: ${backup.fileName}`)
    })
  }

  const restore = async (backup: BackupFile): Promise<void> => {
    if (
      !window.confirm(
        `Ripristinare ${backup.fileName}? Verrà creato uno snapshot del database corrente, poi la connessione verrà riaperta.`
      )
    ) {
      return
    }

    await run(async () => {
      unwrap(await window.arbiterDesk.backups.restore(backup.fileName))
      notify('Backup ripristinato. Il database è stato riaperto.')
    })
  }

  const exportDatabase = async (): Promise<void> => {
    await run(async () => {
      const result = unwrap(await window.arbiterDesk.files.exportDatabase())
      if (result !== null) {
        notify(`Database esportato: ${result.filePath}`)
      }
    })
  }

  const exportJson = async (): Promise<void> => {
    await run(async () => {
      const result = unwrap(await window.arbiterDesk.files.exportJson())
      if (result !== null) {
        notify(`JSON esportato: ${result.filePath}`)
      }
    })
  }

  const importDatabase = async (): Promise<void> => {
    await run(async () => {
      const imported = unwrap(await window.arbiterDesk.files.importDatabase())
      if (imported !== null) {
        notify('Database importato e aperto.')
      }
    })
  }

  const importJson = async (): Promise<void> => {
    await run(async () => {
      const imported = unwrap(await window.arbiterDesk.files.importJson())
      if (imported !== null) {
        notify('Torneo importato da JSON e aperto.')
      }
    })
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Backup e portabilità"
          description="Gli snapshot usano l’API Online Backup di SQLite, quindi catturano correttamente anche le pagine ancora nel WAL."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => void createBackup()} disabled={busy}>
                <Archive size={14} />
                Snapshot manuale
              </Button>
              <Button variant="ghost" onClick={() => void load()} disabled={busy}>
                <RefreshCw size={14} />
                Aggiorna
              </Button>
            </div>
          }
        />

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Button onClick={() => void exportDatabase()} disabled={busy}>
            <Download size={14} />
            Esporta .db
          </Button>
          <Button onClick={() => void exportJson()} disabled={busy}>
            <FileJson size={14} />
            Esporta JSON
          </Button>
          <Button onClick={() => void importDatabase()} disabled={busy}>
            <Upload size={14} />
            Importa .db
          </Button>
          <Button onClick={() => void importJson()} disabled={busy}>
            <FileJson size={14} />
            Importa JSON
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Badge tone="emerald">
            <ShieldCheck size={11} />
            quick_check sul backup
          </Badge>
          <Badge>{snapshot.filePath}</Badge>
        </div>

        {error === null ? null : (
          <p role="alert" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
            {error}
          </p>
        )}
      </Panel>

      <Panel className="p-6">
        <SectionTitle
          title="Snapshot disponibili"
          description="La rotazione elimina solo i file generati da ArbiterDesk nella cartella backups/ del torneo."
        />

        <div className="mt-4">
          {backups.length === 0 ? (
            <EmptyState
              icon={<HardDriveDownload size={30} />}
              title="Nessuno snapshot"
              body="Crea uno snapshot manuale oppure esegui un’operazione che lo richiede: import massivo, restore, generazione turno o correzione retroattiva."
            />
          ) : (
            <div className="grid gap-3">
              {backups.map((backup) => (
                <div
                  key={backup.fileName}
                  className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/5 bg-surface-950/40 px-4 py-3"
                >
                  <div className="grid h-9 w-9 place-items-center rounded-xl border border-white/5 bg-white/[0.03]">
                    <Database size={16} className="text-emerald-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-100">
                      {backup.fileName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      {formatDate(backup.createdAt)} · {formatBytes(backup.sizeBytes)}
                    </p>
                  </div>
                  <Badge>{backup.reason}</Badge>
                  <Button variant="secondary" onClick={() => void restore(backup)} disabled={busy}>
                    Ripristina
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  )
}

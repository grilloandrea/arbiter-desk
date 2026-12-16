import { Archive, Database, Download, FileJson, HardDriveDownload, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { BackupFile } from '@shared/domain'
import { formatBytes, formatDate, unwrap } from '../../lib/format'
import { backupReasonLabel } from '../../lib/labels'
import { Button, EmptyState, Panel, SectionTitle } from '../../components/ui'
import { ErrorAlert } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'

export function BackupsPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [backups, setBackups] = useState<readonly BackupFile[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async (): Promise<void> => {
    try {
      const list = unwrap(await window.arbiterDesk.backups.list())
      setBackups(list)
      setError(null)
    } catch (loadError) {
      setError(loadError)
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
      setError(taskError)
    } finally {
      setBusy(false)
    }
  }

  const createBackup = async (): Promise<void> => {
    await run(async () => {
      unwrap(await window.arbiterDesk.backups.create({ reason: 'MANUAL' }))
      notify('Copia di sicurezza creata.')
    })
  }

  const restore = async (backup: BackupFile): Promise<void> => {
    if (
      !window.confirm(
        `Ripristinare la copia del ${formatDate(backup.createdAt)}? Il torneo attuale verrà salvato prima del ripristino.`
      )
    ) {
      return
    }

    await run(async () => {
      unwrap(await window.arbiterDesk.backups.restore(backup.fileName))
      notify('Copia ripristinata.')
    })
  }

  const deleteBackup = async (backup: BackupFile): Promise<void> => {
    if (!window.confirm('Eliminare questa copia? Il torneo attuale non cambia.')) {
      return
    }

    await run(async () => {
      unwrap(await window.arbiterDesk.backups.delete(backup.fileName))
      notify('Copia di sicurezza eliminata.')
    })
  }

  const exportDatabase = async (): Promise<void> => {
    await run(async () => {
      const result = unwrap(await window.arbiterDesk.files.exportDatabase())
      if (result !== null) {
        notify('Torneo esportato correttamente.')
      }
    })
  }

  const exportJson = async (): Promise<void> => {
    await run(async () => {
      const result = unwrap(await window.arbiterDesk.files.exportJson())
      if (result !== null) {
        notify('Torneo esportato correttamente.')
      }
    })
  }

  const importDatabase = async (): Promise<void> => {
    await run(async () => {
      const imported = unwrap(await window.arbiterDesk.files.importDatabase())
      if (imported !== null) {
        notify('Torneo importato.')
      }
    })
  }

  const importJson = async (): Promise<void> => {
    await run(async () => {
      const imported = unwrap(await window.arbiterDesk.files.importJson())
      if (imported !== null) {
        notify('Torneo importato.')
      }
    })
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Copie di sicurezza"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={() => void createBackup()} disabled={busy}>
                <Archive size={14} />
                Crea copia di sicurezza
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
            Esporta torneo
          </Button>
          <Button onClick={() => void exportJson()} disabled={busy}>
            <FileJson size={14} />
            Esporta JSON
          </Button>
          <Button onClick={() => void importDatabase()} disabled={busy}>
            <Upload size={14} />
            Importa torneo
          </Button>
          <Button onClick={() => void importJson()} disabled={busy}>
            <FileJson size={14} />
            Importa JSON
          </Button>
        </div>

        {error === null ? null : <ErrorAlert error={error} className="mt-4" />}
      </Panel>

      <Panel className="p-6">
        <SectionTitle title="Copie disponibili" />

        <div className="mt-4">
          {backups.length === 0 ? (
            <EmptyState
              icon={<HardDriveDownload size={30} />}
              title="Nessuna copia"
              body="Le copie manuali e automatiche appariranno qui."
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
                    <p className="text-xs font-medium text-slate-100">
                      {backupReasonLabel(backup.reason)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {formatDate(backup.createdAt)} · {formatBytes(backup.sizeBytes)} ·{' '}
                      <span className="numeric">{backup.fileName}</span>
                    </p>
                  </div>
                  <Button variant="secondary" onClick={() => void restore(backup)} disabled={busy}>
                    Ripristina
                  </Button>
                  <Button
                    variant="danger"
                    onClick={() => void deleteBackup(backup)}
                    disabled={busy}
                  >
                    <Trash2 size={14} />
                    Elimina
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

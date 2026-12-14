import {
  Archive,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  FileSpreadsheet,
  Monitor,
  Printer,
  Settings2,
  ShieldCheck,
  Swords,
  Trophy,
  Users,
  X
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { TournamentSnapshot, TournamentStatus } from '@shared/domain'
import { errorMessage, formatDate, modeLabel, pairingLabel, statusLabel, unwrap } from '../../lib/format'
import { Badge, Button, Panel } from '../../components/ui'
import { BackupsPanel } from './BackupsPanel'
import { ImportPanel } from './ImportPanel'
import { PlayersPanel } from './PlayersPanel'
import { PrintModal } from './PrintModal'
import { ProjectorModal } from './ProjectorModal'
import { RoundManagerPanel } from './RoundManagerPanel'
import { SettingsPanel } from './SettingsPanel'
import { StandingsPanel } from './StandingsPanel'
import { TeamsPanel } from './TeamsPanel'
import { WorkspaceContext } from './workspaceContext'

type Tab = 'rounds' | 'standings' | 'players' | 'teams' | 'import' | 'backups' | 'settings'

function statusTone(status: TournamentStatus): 'neutral' | 'emerald' | 'sky' {
  if (status === 'ACTIVE') return 'emerald'
  if (status === 'COMPLETED') return 'sky'
  return 'neutral'
}

const TABS: readonly { id: Tab; label: string; icon: typeof Users; teamOnly?: boolean }[] = [
  { id: 'rounds', label: 'Turni', icon: Swords },
  { id: 'standings', label: 'Classifica', icon: Trophy },
  { id: 'players', label: 'Giocatori', icon: Users },
  { id: 'teams', label: 'Squadre', icon: ShieldCheck, teamOnly: true },
  { id: 'import', label: 'Import', icon: FileSpreadsheet },
  { id: 'backups', label: 'Backup', icon: Archive },
  { id: 'settings', label: 'Impostazioni', icon: Settings2 }
]

export function Workspace({
  snapshot,
  refresh,
  notify,
  onClosed
}: {
  snapshot: TournamentSnapshot
  refresh: () => Promise<void>
  notify: (message: string, tone?: 'success' | 'error') => void
  onClosed: () => void
}): JSX.Element {
  const [tab, setTab] = useState<Tab>('rounds')
  const [busy, setBusy] = useState(false)
  const [projectorOpen, setProjectorOpen] = useState(false)
  const [printOpen, setPrintOpen] = useState(false)
  const tournament = snapshot.tournament
  const status = tournament.status
  const availableTabs = TABS.filter(
    (entry) => entry.teamOnly !== true || tournament.mode === 'TEAM'
  )

  useEffect(() => {
    if (tab === 'teams' && tournament.mode !== 'TEAM') {
      setTab('players')
    }
  }, [tab, tournament.mode])

  const changeStatus = async (next: TournamentStatus): Promise<void> => {
    setBusy(true)

    try {
      unwrap(await window.arbiterDesk.tournament.setStatus(next))
      await refresh()
      notify(`Stato aggiornato: ${statusLabel(next)}.`)
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const close = async (): Promise<void> => {
    if (!window.confirm('Chiudere il torneo? I dati restano nel file .db.')) {
      return
    }

    setBusy(true)

    try {
      unwrap(await window.arbiterDesk.tournament.close())
      onClosed()
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <WorkspaceContext.Provider value={{ snapshot, refresh, notify }}>
      <div className="grid gap-5">
        <Panel className="overflow-hidden">
          <div className="flex flex-col gap-5 border-b border-white/5 px-6 py-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-emerald-400/20 bg-emerald-400/10">
                {tournament.mode === 'TEAM' ? (
                  <Users size={22} className="text-sky-300" />
                ) : (
                  <CalendarDays size={22} className="text-emerald-300" />
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={statusTone(status)}>{statusLabel(status)}</Badge>
                  <Badge>{modeLabel(tournament.mode)}</Badge>
                  <Badge>{pairingLabel(tournament.pairingSystem)}</Badge>
                  <span className="numeric text-[10px] text-slate-600">
                    rev. {tournament.revision}
                  </span>
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                  {tournament.name}
                </h1>
                <p className="mt-1 truncate text-[11px] text-slate-600">{snapshot.filePath}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => setProjectorOpen(true)}>
                <Monitor size={14} />
                Projector
              </Button>
              <Button onClick={() => setPrintOpen(true)}>
                <Printer size={14} />
                Stampe PDF
              </Button>
              {status === 'SETUP' ? (
                <Button
                  variant="primary"
                  onClick={() => void changeStatus('ACTIVE')}
                  disabled={busy}
                >
                  <CheckCircle2 size={14} />
                  Attiva torneo
                </Button>
              ) : null}
              {status === 'ACTIVE' ? (
                <Button
                  variant="primary"
                  onClick={() => void changeStatus('COMPLETED')}
                  disabled={busy}
                >
                  <CheckCircle2 size={14} />
                  Concludi
                </Button>
              ) : null}
              {status === 'COMPLETED' ? (
                <Button onClick={() => void changeStatus('ACTIVE')} disabled={busy}>
                  Riapri
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => void close()} disabled={busy}>
                <X size={14} />
                Chiudi torneo
              </Button>
            </div>
          </div>

          <div className="grid gap-2 px-4 py-3 sm:grid-cols-4">
            {[
              ['Giocatori', snapshot.counts.players],
              ['Squadre', snapshot.counts.teams],
              ['Turni', snapshot.counts.rounds],
              ['Partite', snapshot.counts.games]
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-950/35 px-4 py-2"
              >
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">
                  {label}
                </span>
                <span className="numeric text-sm text-slate-200">{value}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto border-t border-white/5 px-4 py-2">
            {availableTabs.map((entry) => {
              const Icon = entry.icon
              const active = tab === entry.id

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setTab(entry.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? 'border border-white/10 bg-white/[0.06] text-slate-100'
                      : 'border border-transparent text-slate-500 hover:bg-white/[0.03] hover:text-slate-300'
                  }`}
                >
                  <Icon size={14} />
                  {entry.label}
                </button>
              )
            })}
          </div>
        </Panel>

        <div>
          <Button variant="ghost" className="mb-3 px-0" onClick={() => void refresh()} disabled={busy}>
            <ChevronLeft size={14} className="rotate-90" />
            Aggiorna dati dal database
          </Button>
          {tab === 'rounds' ? <RoundManagerPanel /> : null}
          {tab === 'standings' ? <StandingsPanel /> : null}
          {tab === 'players' ? <PlayersPanel /> : null}
          {tab === 'teams' && tournament.mode === 'TEAM' ? <TeamsPanel /> : null}
          {tab === 'import' ? <ImportPanel /> : null}
          {tab === 'backups' ? <BackupsPanel /> : null}
          {tab === 'settings' ? <SettingsPanel /> : null}
        </div>

        <footer className="border-t border-white/5 pt-4 text-[11px] text-slate-600">
          Creato {formatDate(tournament.createdAt)} · aggiornato {formatDate(tournament.updatedAt)} · file
          locale SQLite con WAL e synchronous FULL.
        </footer>

        {projectorOpen ? (
          <ProjectorModal onClose={() => setProjectorOpen(false)} />
        ) : null}
        {printOpen ? <PrintModal onClose={() => setPrintOpen(false)} /> : null}
      </div>
    </WorkspaceContext.Provider>
  )
}

import {
  Archive,
  CalendarDays,
  CheckCircle2,
  FileSpreadsheet,
  History,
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
import { errorMessage, modeLabel, pairingLabel, statusLabel, unwrap } from '../../lib/format'
import { Badge, Button, Panel } from '../../components/ui'
import { AuditPanel } from './AuditPanel'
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

type Tab =
  | 'rounds'
  | 'standings'
  | 'players'
  | 'teams'
  | 'import'
  | 'backups'
  | 'audit'
  | 'settings'

function statusTone(status: TournamentStatus): 'neutral' | 'emerald' | 'sky' {
  if (status === 'ACTIVE') return 'emerald'
  if (status === 'COMPLETED') return 'sky'
  return 'neutral'
}

const TABS: readonly { id: Tab; label: string; icon: typeof Users; teamOnly?: boolean }[] = [
  { id: 'rounds', label: 'Turni', icon: Swords },
  { id: 'standings', label: 'Classifica', icon: Trophy },
  { id: 'players', label: 'Iscritti', icon: Users },
  { id: 'teams', label: 'Squadre', icon: ShieldCheck, teamOnly: true },
  { id: 'import', label: 'Importa', icon: FileSpreadsheet },
  { id: 'backups', label: 'Copie di sicurezza', icon: Archive },
  { id: 'audit', label: 'Attività', icon: History },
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
    if (!window.confirm('Chiudere il torneo? I dati restano nel file.')) {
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

  const counts: [string, number][] = [
    ['Iscritti', snapshot.counts.players],
    ['Turni', snapshot.counts.rounds],
    ['Partite', snapshot.counts.games]
  ]

  if (tournament.mode === 'TEAM') {
    counts.splice(1, 0, ['Squadre', snapshot.counts.teams])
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
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">
                  {tournament.name}
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button onClick={() => setProjectorOpen(true)}>
                <Monitor size={14} />
                Proiettore
              </Button>
              <Button onClick={() => setPrintOpen(true)}>
                <Printer size={14} />
                Stampe e PDF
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
                  Concludi torneo
                </Button>
              ) : null}
              {status === 'COMPLETED' ? (
                <Button onClick={() => void changeStatus('ACTIVE')} disabled={busy}>
                  Riapri torneo
                </Button>
              ) : null}
              <Button variant="ghost" onClick={() => void close()} disabled={busy}>
                <X size={14} />
                Chiudi
              </Button>
            </div>
          </div>

          <div
            className="grid gap-2 px-4 py-3"
            style={{ gridTemplateColumns: `repeat(${counts.length}, minmax(0, 1fr))` }}
          >
            {counts.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between rounded-xl border border-white/5 bg-surface-950/35 px-4 py-2"
              >
                <span className="text-[11px] text-slate-500">{label}</span>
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
          {tab === 'rounds' ? <RoundManagerPanel /> : null}
          {tab === 'standings' ? <StandingsPanel /> : null}
          {tab === 'players' ? <PlayersPanel /> : null}
          {tab === 'teams' && tournament.mode === 'TEAM' ? <TeamsPanel /> : null}
          {tab === 'import' ? <ImportPanel /> : null}
          {tab === 'backups' ? <BackupsPanel /> : null}
          {tab === 'audit' ? <AuditPanel /> : null}
          {tab === 'settings' ? <SettingsPanel /> : null}
        </div>

        {projectorOpen ? (
          <ProjectorModal onClose={() => setProjectorOpen(false)} />
        ) : null}
        {printOpen ? <PrintModal onClose={() => setPrintOpen(false)} /> : null}
      </div>
    </WorkspaceContext.Provider>
  )
}

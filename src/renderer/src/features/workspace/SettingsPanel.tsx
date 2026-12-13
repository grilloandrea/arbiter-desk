import { Lock, Pencil, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { TournamentSettingsInput } from '@shared/domain'
import { errorMessage, modeLabel, pairingLabel, tieBreakLabel, unwrap } from '../../lib/format'
import { TournamentForm } from '../../components/TournamentForm'
import { Badge, Button, Modal, Panel, SectionTitle } from '../../components/ui'
import { useWorkspace } from './workspaceContext'

function settingsOf(tournament: ReturnType<typeof useWorkspace>['snapshot']['tournament']): TournamentSettingsInput {
  return {
    name: tournament.name,
    mode: tournament.mode,
    pairingSystem: tournament.pairingSystem,
    roundRobinCycles: tournament.roundRobinCycles,
    totalRounds: tournament.totalRounds,
    boardsPerTeam: tournament.boardsPerTeam,
    enforceBoardOrder: tournament.enforceBoardOrder,
    scoringGame: tournament.scoringGame,
    scoringMatch: tournament.scoringMatch,
    initialRankingRule: tournament.initialRankingRule,
    initialSeed: tournament.initialSeed,
    initialColor: tournament.initialColor,
    tieBreaks: tournament.tieBreaks,
    byePointsMode: tournament.byePointsMode,
    categoryReferenceYear: tournament.categoryReferenceYear
  }
}

export function SettingsPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const tournament = snapshot.tournament
  const editable = tournament.status === 'SETUP'

  const rows = [
    ['Modalità', modeLabel(tournament.mode)],
    ['Sistema', pairingLabel(tournament.pairingSystem)],
    ['Turni', String(tournament.totalRounds)],
    [
      'Scacchiere per squadra',
      tournament.mode === 'TEAM' ? String(tournament.boardsPerTeam) : '—'
    ],
    [
      'Ordine formazione',
      tournament.mode === 'TEAM'
        ? tournament.enforceBoardOrder
          ? 'Vincolato'
          : 'Libero'
        : '—'
    ],
    ['Punteggio partita', tournament.scoringGame],
    ['Punteggio match', tournament.scoringMatch],
    ['Bye richiesto', `${tournament.byePointsMode} punti`],
    ['Colore iniziale', tournament.initialColor === 'W' ? 'Bianco' : 'Nero'],
    ['Ordinamento iniziale', tournament.initialRankingRule],
    ['Anno categorie', tournament.categoryReferenceYear?.toString() ?? '—']
  ]

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Configurazione del torneo"
          description="Le impostazioni sono bloccate dopo l’attivazione per non invalidare abbinamenti e storico."
          action={
            <Button
              variant={editable ? 'primary' : 'secondary'}
              onClick={() => setEditing(true)}
              disabled={!editable}
            >
              {editable ? <Pencil size={14} /> : <Lock size={14} />}
              {editable ? 'Modifica configurazione' : 'Configurazione bloccata'}
            </Button>
          }
        />

        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-surface-950/45 px-4 py-2.5"
            >
              <span className="text-xs text-slate-500">{label}</span>
              <span className="numeric text-right text-xs text-slate-200">{value}</span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="p-6">
        <SectionTitle
          title="Spareggi"
          description="Ordine applicato dal motore SIMPLIFIED_C07_V1. I criteri non applicabili vengono saltati, non azzerati."
        />
        <ol className="mt-4 grid gap-2">
          {tournament.tieBreaks.map((code, index) => (
            <li
              key={code}
              className="flex items-center gap-3 rounded-xl border border-white/5 bg-surface-950/45 px-4 py-2.5"
            >
              <span className="numeric grid h-6 w-6 place-items-center rounded-lg bg-white/[0.05] text-[10px] text-slate-400">
                {index + 1}
              </span>
              <span className="text-xs font-medium text-slate-200">{tieBreakLabel(code)}</span>
              {code === 'GP' && tournament.mode === 'INDIVIDUAL' ? (
                <Badge tone="amber">Saltato nell’individuale</Badge>
              ) : null}
            </li>
          ))}
          {tournament.tieBreaks.length === 0 ? (
            <li className="text-xs text-slate-500">Nessuno spareggio configurato.</li>
          ) : null}
        </ol>
      </Panel>

      <Panel className="p-6">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 shrink-0 text-emerald-300" size={18} />
          <div>
            <h3 className="text-sm font-semibold text-slate-100">Perimetro regolamentare</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Abbinamenti <span className="numeric">CUSTOM_WEIGHTED_SWISS_V1</span> e spareggi{' '}
              <span className="numeric">SIMPLIFIED_C07_V1</span>. Non sono dichiarate certificazioni
              FIDE Dutch C.04.3 o C.07 2026 complete.
            </p>
          </div>
        </div>
      </Panel>

      {editing ? (
        <Modal
          title="Modifica configurazione"
          description="Le modifiche sono consentite solo in preparazione e vengono registrate nell’audit log."
          onClose={() => setEditing(false)}
          wide
        >
          <TournamentForm
            initial={settingsOf(tournament)}
            submitLabel="Salva configurazione"
            onCancel={() => setEditing(false)}
            onSubmit={async (settings) => {
              try {
                unwrap(await window.arbiterDesk.tournament.updateSettings(settings))
                setEditing(false)
                await refresh()
                notify('Configurazione aggiornata.')
              } catch (error) {
                notify(errorMessage(error), 'error')
                throw error
              }
            }}
          />
        </Modal>
      ) : null}
    </div>
  )
}

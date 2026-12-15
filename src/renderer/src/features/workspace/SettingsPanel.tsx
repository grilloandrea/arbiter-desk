import { Lock, Pencil } from 'lucide-react'
import { useState } from 'react'
import type { TournamentSettingsInput } from '@shared/domain'
import {
  errorMessage,
  modeLabel,
  pairingLabel,
  tieBreakLabel,
  unwrap
} from '../../lib/format'
import { initialRankingLabel } from '../../lib/labels'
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

function scoringLabel(value: string): string {
  if (value === '1-0.5-0') return '1 – ½ – 0'
  return value.replaceAll('-', ' – ')
}

export function SettingsPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [editing, setEditing] = useState(false)
  const tournament = snapshot.tournament
  const editable = tournament.status === 'SETUP'
  const teamMode = tournament.mode === 'TEAM'

  const rows: [string, string][] = [
    ['Modalità', modeLabel(tournament.mode)],
    ['Sistema', pairingLabel(tournament.pairingSystem)],
    ['Turni', String(tournament.totalRounds)]
  ]

  if (teamMode) {
    rows.push(
      ['Scacchiere per squadra', String(tournament.boardsPerTeam)],
      ['Ordine formazione', tournament.enforceBoardOrder ? 'Vincolato' : 'Libero'],
      ['Punteggio incontro', scoringLabel(tournament.scoringMatch)]
    )
  }

  rows.push(
    ['Punteggio partita', scoringLabel(tournament.scoringGame)],
    ['Punti per riposo richiesto', `${tournament.byePointsMode === 0 ? '0' : '0,5'} punti`],
    ['Colore iniziale', tournament.initialColor === 'W' ? 'Bianco' : 'Nero'],
    ['Ordinamento iniziale', initialRankingLabel(tournament.initialRankingRule)],
    ['Anno categorie', tournament.categoryReferenceYear?.toString() ?? '—']
  )

  if (tournament.initialRankingRule === 'RANDOM' && tournament.initialSeed !== null) {
    rows.push(['Codice del sorteggio', tournament.initialSeed])
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-6">
        <SectionTitle
          title="Impostazioni del torneo"
          description={
            editable
              ? undefined
              : 'Le impostazioni sono bloccate dopo l’attivazione del torneo.'
          }
          action={
            <Button
              variant={editable ? 'primary' : 'secondary'}
              onClick={() => setEditing(true)}
              disabled={!editable}
            >
              {editable ? <Pencil size={14} /> : <Lock size={14} />}
              {editable ? 'Modifica impostazioni' : 'Impostazioni bloccate'}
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
        <SectionTitle title="Spareggi" />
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
              {code === 'GP' && !teamMode ? (
                <Badge tone="amber">Non applicato nell’individuale</Badge>
              ) : null}
            </li>
          ))}
          {tournament.tieBreaks.length === 0 ? (
            <li className="text-xs text-slate-500">Nessuno spareggio configurato.</li>
          ) : null}
        </ol>
      </Panel>

      {editing ? (
        <Modal
          title="Modifica impostazioni"
          onClose={() => setEditing(false)}
          wide
        >
          <TournamentForm
            initial={settingsOf(tournament)}
            submitLabel="Salva impostazioni"
            onCancel={() => setEditing(false)}
            onSubmit={async (settings) => {
              try {
                unwrap(await window.arbiterDesk.tournament.updateSettings(settings))
                setEditing(false)
                await refresh()
                notify('Impostazioni aggiornate.')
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

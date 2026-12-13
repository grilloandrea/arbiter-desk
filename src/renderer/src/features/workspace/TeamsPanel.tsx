import { GripVertical, Pencil, Plus, Shield, Trash2, Users } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { TeamDraft, TeamRecord } from '@shared/domain'
import { errorMessage, splitPausedRounds, unwrap } from '../../lib/format'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  Modal,
  Panel,
  SectionTitle
} from '../../components/ui'
import { useWorkspace } from './workspaceContext'

function TeamForm({
  team,
  onSaved,
  onClose
}: {
  team: TeamRecord | null
  onSaved: () => void
  onClose: () => void
}): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [name, setName] = useState(team?.name ?? '')
  const [club, setClub] = useState(team?.club ?? '')
  const [tpn, setTpn] = useState(team?.tpn.toString() ?? '')
  const [withdrawn, setWithdrawn] = useState(team?.isWithdrawn ?? false)
  const [paused, setPaused] = useState(team?.pausedRounds.join(', ') ?? '')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const submit = async (): Promise<void> => {
    setSubmitting(true)
    setError(null)
    const draft: TeamDraft = {
      name: name.trim(),
      club: club.trim() === '' ? null : club.trim(),
      tpn: tpn.trim() === '' ? null : Number(tpn),
      isWithdrawn: withdrawn,
      pausedRounds: splitPausedRounds(paused)
    }

    try {
      if (team === null) {
        unwrap(await window.arbiterDesk.teams.create(draft))
      } else {
        unwrap(await window.arbiterDesk.teams.update({ ...draft, id: team.id }))
      }

      await refresh()
      notify(team === null ? 'Squadra creata.' : 'Squadra aggiornata.')
      onSaved()
    } catch (submitError) {
      setError(errorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome squadra">
          <Input
            ref={nameRef}
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <Field label="Circolo / società">
          <Input value={club} onChange={(event) => setClub(event.target.value)} />
        </Field>
        <Field label="TPN" hint="Lasciare vuoto per il prossimo numero.">
          <Input
            type="number"
            min={1}
            value={tpn}
            onChange={(event) => setTpn(event.target.value)}
          />
        </Field>
        <Field label="Turni di pausa" hint="Numeri separati da virgola">
          <Input value={paused} onChange={(event) => setPaused(event.target.value)} />
        </Field>
      </div>
      <Checkbox
        checked={withdrawn}
        onChange={setWithdrawn}
        label="Squadra ritirata"
        hint="Non entra nel pool di abbinamento."
      />

      <div className="rounded-xl border border-white/5 bg-surface-950/40 px-4 py-3 text-[11px] leading-5 text-slate-500">
        {snapshot.players.filter((player) => player.teamId === team?.id).length} giocatori nel
        roster attuale. Le riserve non hanno limite; il media Elo usa i primi{' '}
        {snapshot.tournament.boardsPerTeam} giocatori attivi per ordine roster.
      </div>

      {error === null ? null : (
        <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={submitting}>
          Annulla
        </Button>
        <Button type="submit" variant="primary" disabled={submitting}>
          {submitting ? 'Salvataggio…' : team === null ? 'Crea squadra' : 'Aggiorna'}
        </Button>
      </div>
    </form>
  )
}

export function TeamsPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<TeamRecord | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const canReorder = snapshot.rounds.every((round) => round.status === 'DRAFT')

  const teams = useMemo(() => {
    const sorted = [...snapshot.teams].sort((left, right) => left.tpn - right.tpn)
    const search = query.trim().toLowerCase()

    return search === ''
      ? sorted
      : sorted.filter((team) => `${team.name} ${team.club ?? ''}`.toLowerCase().includes(search))
  }, [query, snapshot.teams])

  const reorder = async (targetId: string): Promise<void> => {
    if (draggedId === null || draggedId === targetId || query.trim() !== '') {
      return
    }

    const ordered = [...snapshot.teams].sort((left, right) => left.tpn - right.tpn)
    const from = ordered.findIndex((team) => team.id === draggedId)
    const to = ordered.findIndex((team) => team.id === targetId)
    const next = [...ordered]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)

    try {
      unwrap(
        await window.arbiterDesk.teams.reorder(next.map((team) => team.id))
      )
      await refresh()
      notify('Ordine squadre aggiornato.')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setDraggedId(null)
    }
  }

  const remove = async (team: TeamRecord): Promise<void> => {
    if (!window.confirm(`Eliminare la squadra ${team.name}?`)) {
      return
    }

    try {
      unwrap(await window.arbiterDesk.teams.delete(team.id))
      await refresh()
      notify('Squadra eliminata.')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-5">
        <SectionTitle
          title="Squadre"
          description="Roster illimitato, titolari e riserve. Il media Elo viene ricalcolato automaticamente."
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus size={14} />
              Nuova squadra
            </Button>
          }
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cerca squadra o circolo…"
            className="max-w-sm"
          />
          <div className="flex items-center gap-2">
            <Badge>{teams.length} squadre</Badge>
            {canReorder ? <Badge tone="emerald">Riordino attivo</Badge> : <Badge tone="amber">Ordine bloccato</Badge>}
          </div>
        </div>

        <div className="mt-4 max-h-[62vh] overflow-auto rounded-xl border border-white/5">
          {teams.length === 0 ? (
            <EmptyState
              icon={<Users size={28} />}
              title="Nessuna squadra"
              body="Crea almeno due squadre, poi aggiungi i giocatori al roster dalla sezione Giocatori."
              action={
                <Button variant="primary" onClick={() => setCreating(true)}>
                  <Plus size={14} />
                  Crea la prima squadra
                </Button>
              }
            />
          ) : (
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-surface-900/95 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="w-8 px-3 py-2.5" />
                  <th className="px-3 py-2.5">TPN</th>
                  <th className="px-3 py-2.5">Squadra</th>
                  <th className="px-3 py-2.5">Circolo</th>
                  <th className="px-3 py-2.5">Roster</th>
                  <th className="px-3 py-2.5">Media Elo</th>
                  <th className="px-3 py-2.5">Stato</th>
                  <th className="px-3 py-2.5 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {teams.map((team) => {
                  const roster = snapshot.players.filter((player) => player.teamId === team.id)

                  return (
                    <tr
                      key={team.id}
                      draggable={canReorder && query.trim() === ''}
                      onDragStart={() => setDraggedId(team.id)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={() => void reorder(team.id)}
                      className="bg-surface-950/20 transition hover:bg-white/[0.025]"
                    >
                      <td className="px-3 py-2.5 text-slate-600">
                        {canReorder && query.trim() === '' ? <GripVertical size={14} /> : null}
                      </td>
                      <td className="numeric px-3 py-2.5 text-xs text-slate-300">{team.tpn}</td>
                      <td className="px-3 py-2.5">
                        <p className="text-xs font-medium text-slate-100">{team.name}</p>
                        <p className="mt-0.5 text-[10px] text-slate-600">
                          {team.averageEloCount} giocatori nel calcolo
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-400">{team.club ?? '—'}</td>
                      <td className="numeric px-3 py-2.5 text-xs text-slate-300">
                        {roster.length}
                      </td>
                      <td className="numeric px-3 py-2.5 text-xs text-slate-200">
                        {team.averageEloCount === 0 ? '—' : team.averageElo.toFixed(0)}
                      </td>
                      <td className="px-3 py-2.5">
                        {team.isWithdrawn ? (
                          <Badge tone="rose">Ritirata</Badge>
                        ) : (
                          <Badge tone="emerald">Attiva</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            className="px-2 py-1"
                            onClick={() => setEditing(team)}
                            aria-label="Modifica squadra"
                          >
                            <Pencil size={13} />
                          </Button>
                          <Button
                            variant="ghost"
                            className="px-2 py-1 text-rose-300 hover:text-rose-200"
                            onClick={() => void remove(team)}
                            aria-label="Elimina squadra"
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      <Panel className="p-5">
        <div className="flex items-start gap-3">
          <Shield className="mt-0.5 shrink-0 text-sky-300" size={18} />
          <p className="text-xs leading-5 text-slate-500">
            Dopo la pubblicazione del Turno 1 il TPN delle squadre e l’ordine del roster sono
            bloccati. Un trasferimento successivo richiede conferma esplicita, snapshot e audit.
          </p>
        </div>
      </Panel>

      {creating ? (
        <Modal
          title="Nuova squadra"
          description="Il TPN è progressivo e modificabile finché il torneo è in preparazione."
          onClose={() => setCreating(false)}
        >
          <TeamForm
            team={null}
            onClose={() => setCreating(false)}
            onSaved={() => setCreating(false)}
          />
        </Modal>
      ) : null}

      {editing !== null ? (
        <Modal
          title={`Modifica ${editing.name}`}
          description="Il media Elo viene ricalcolato dai primi giocatori attivi del roster."
          onClose={() => setEditing(null)}
        >
          <TeamForm
            team={editing}
            onClose={() => setEditing(null)}
            onSaved={() => setEditing(null)}
          />
        </Modal>
      ) : null}
    </div>
  )
}

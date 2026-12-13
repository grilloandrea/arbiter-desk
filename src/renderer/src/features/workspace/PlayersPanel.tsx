import { GripVertical, Pencil, Plus, Search, Trash2, UserRound, Users } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { PlayerDraft, PlayerRecord, TeamRecord } from '@shared/domain'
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
  SectionTitle,
  Select
} from '../../components/ui'
import { useWorkspace } from './workspaceContext'

function numberOrZero(value: string): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0
}

function numberOrNull(value: string): number | null {
  if (value.trim() === '') {
    return null
  }

  const parsed = Number(value)
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null
}

interface FormValues {
  firstName: string
  lastName: string
  gender: 'M' | 'F'
  titleCategory: PlayerDraft['titleCategory']
  birthYear: string
  eloFide: string
  eloFsi: string
  federation: string
  fideId: string
  isActive: boolean
  pausedRounds: string
  tpn: string
  teamId: string
  rosterOrder: string
}

function emptyValues(teams: readonly TeamRecord[]): FormValues {
  return {
    firstName: '',
    lastName: '',
    gender: 'M',
    titleCategory: 'NC',
    birthYear: '',
    eloFide: '0',
    eloFsi: '0',
    federation: 'ITA',
    fideId: '',
    isActive: true,
    pausedRounds: '',
    tpn: '',
    teamId: teams[0]?.id ?? '',
    rosterOrder: ''
  }
}

function valuesFromPlayer(player: PlayerRecord): FormValues {
  return {
    firstName: player.firstName,
    lastName: player.lastName,
    gender: player.gender,
    titleCategory: player.titleCategory,
    birthYear: player.birthYear?.toString() ?? '',
    eloFide: String(player.eloFide),
    eloFsi: String(player.eloFsi),
    federation: player.federation,
    fideId: player.fideId ?? '',
    isActive: player.isActive,
    pausedRounds: player.pausedRounds.join(', '),
    tpn: player.tpn?.toString() ?? '',
    teamId: player.teamId ?? '',
    rosterOrder: player.rosterOrder?.toString() ?? ''
  }
}

function PlayerForm({
  player,
  quick,
  onSaved,
  onClose
}: {
  player: PlayerRecord | null
  quick: boolean
  onSaved: (quick: boolean) => void
  onClose: () => void
}): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [values, setValues] = useState<FormValues>(() =>
    player === null ? emptyValues(snapshot.teams) : valuesFromPlayer(player)
  )
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [transferConfirmed, setTransferConfirmed] = useState(false)
  const firstNameRef = useRef<HTMLInputElement>(null)
  const teamMode = snapshot.tournament.mode === 'TEAM'
  const existingTeam = player?.teamId ?? null
  const selectedTeam = values.teamId === '' ? null : values.teamId
  const teamChanged = player !== null && existingTeam !== selectedTeam
  const transferNeedsConfirmation =
    teamChanged && snapshot.tournament.status !== 'SETUP'

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]): void =>
    setValues((current) => ({ ...current, [key]: value }))

  const resetForNext = (): void => {
    setValues((current) => ({
      ...emptyValues(snapshot.teams),
      gender: current.gender,
      titleCategory: current.titleCategory,
      eloFide: current.eloFide,
      eloFsi: current.eloFsi,
      federation: current.federation,
      teamId: current.teamId
    }))
    window.setTimeout(() => firstNameRef.current?.focus(), 0)
  }

  const submit = async (): Promise<void> => {
    if (transferNeedsConfirmation && !transferConfirmed) {
      setError('Conferma esplicitamente il trasferimento dopo l’inizio del torneo.')
      return
    }

    setSubmitting(true)
    setError(null)

    const draft: PlayerDraft = {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      gender: values.gender,
      birthYear: numberOrNull(values.birthYear),
      titleCategory: values.titleCategory,
      eloFide: numberOrZero(values.eloFide),
      eloFsi: numberOrZero(values.eloFsi),
      federation: values.federation.trim().toUpperCase() || 'ITA',
      fideId: values.fideId.trim() === '' ? null : values.fideId.trim(),
      isActive: values.isActive,
      pausedRounds: splitPausedRounds(values.pausedRounds),
      tpn: teamMode ? null : numberOrNull(values.tpn),
      teamId: teamMode ? selectedTeam : null,
      rosterOrder: teamMode ? numberOrNull(values.rosterOrder) : null
    }

    try {
      if (player === null) {
        unwrap(await window.arbiterDesk.players.create(draft))
      } else {
        unwrap(
          await window.arbiterDesk.players.update({
            ...draft,
            id: player.id,
            confirmTransfer: transferNeedsConfirmation && transferConfirmed
          })
        )
      }

      await refresh()
      notify(player === null ? 'Giocatore inserito.' : 'Giocatore aggiornato.')
      onSaved(quick && player === null)

      if (quick && player === null) {
        resetForNext()
      }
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
      onKeyDown={(event) => {
        const target = event.target as HTMLElement
        const tag = target.tagName.toLowerCase()

        if (
          event.key === 'Enter' &&
          !event.shiftKey &&
          tag !== 'textarea' &&
          tag !== 'select' &&
          tag !== 'button'
        ) {
          event.preventDefault()
          void submit()
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome">
          <Input
            ref={firstNameRef}
            autoFocus
            value={values.firstName}
            onChange={(event) => set('firstName', event.target.value)}
            required
          />
        </Field>
        <Field label="Cognome">
          <Input
            value={values.lastName}
            onChange={(event) => set('lastName', event.target.value)}
            required
          />
        </Field>
        <Field label="Sesso">
          <Select
            value={values.gender}
            onChange={(event) => set('gender', event.target.value as 'M' | 'F')}
          >
            <option value="M">Maschile</option>
            <option value="F">Femminile</option>
          </Select>
        </Field>
        <Field label="Titolo / categoria">
          <Select
            value={values.titleCategory}
            onChange={(event) =>
              set('titleCategory', event.target.value as PlayerDraft['titleCategory'])
            }
          >
            {['GM', 'IM', 'FM', 'CM', 'M', 'CN', '1N', '2N', '3N', 'NC'].map((title) => (
              <option key={title} value={title}>
                {title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Anno di nascita">
          <Input
            type="number"
            min={1900}
            max={2100}
            value={values.birthYear}
            onChange={(event) => set('birthYear', event.target.value)}
          />
        </Field>
        <Field label="Federazione">
          <Input
            value={values.federation}
            onChange={(event) => set('federation', event.target.value)}
            maxLength={8}
          />
        </Field>
        <Field label="Elo FIDE">
          <Input
            type="number"
            min={0}
            max={4000}
            value={values.eloFide}
            onChange={(event) => set('eloFide', event.target.value)}
          />
        </Field>
        <Field label="Elo FSI">
          <Input
            type="number"
            min={0}
            max={4000}
            value={values.eloFsi}
            onChange={(event) => set('eloFsi', event.target.value)}
          />
        </Field>
        <Field label="FIDE ID">
          <Input
            value={values.fideId}
            onChange={(event) => set('fideId', event.target.value)}
          />
        </Field>
        <Field label="Turni di pausa" hint="Numeri separati da virgola, es. 2, 4">
          <Input
            value={values.pausedRounds}
            onChange={(event) => set('pausedRounds', event.target.value)}
          />
        </Field>

        {teamMode ? (
          <>
            <Field label="Squadra">
              <Select
                value={values.teamId}
                onChange={(event) => set('teamId', event.target.value)}
                required
              >
                <option value="">Seleziona squadra…</option>
                {snapshot.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.tpn}. {team.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Ordine roster" hint="Lasciare vuoto per il prossimo posto disponibile.">
              <Input
                type="number"
                min={1}
                value={values.rosterOrder}
                onChange={(event) => set('rosterOrder', event.target.value)}
              />
            </Field>
          </>
        ) : (
          <Field label="TPN" hint="Lasciare vuoto per assegnare il prossimo numero.">
            <Input
              type="number"
              min={1}
              value={values.tpn}
              onChange={(event) => set('tpn', event.target.value)}
            />
          </Field>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <Checkbox
          checked={values.isActive}
          onChange={(checked) => set('isActive', checked)}
          label="Giocatore attivo"
          hint="I giocatori inattivi non entrano nel pool di abbinamento."
        />
        {transferNeedsConfirmation ? (
          <div className="grid gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 px-3 py-3 text-xs leading-5 text-amber-200">
            <p>
              Cambio squadra dopo l’inizio: verrà creato uno snapshot e registrata una correzione
              esplicita nell’audit.
            </p>
            <label className="flex items-center gap-2 text-amber-100">
              <input
                type="checkbox"
                checked={transferConfirmed}
                onChange={(event) => setTransferConfirmed(event.target.checked)}
                className="h-4 w-4 accent-amber-400"
              />
              Confermo il trasferimento e la correzione storica
            </label>
          </div>
        ) : null}
      </div>

      {error === null ? null : (
        <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] text-slate-600">
          {quick ? 'Premi Invio per salvare e passare al record successivo.' : 'Invio salva il record.'}
        </p>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Annulla
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Salvataggio…' : player === null ? 'Salva' : 'Aggiorna'}
          </Button>
        </div>
      </div>
    </form>
  )
}

export function PlayersPanel(): JSX.Element {
  const { snapshot, refresh, notify } = useWorkspace()
  const [search, setSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [quick, setQuick] = useState(false)
  const [editing, setEditing] = useState<PlayerRecord | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const teamMode = snapshot.tournament.mode === 'TEAM'
  const canReorder = snapshot.rounds.every((round) => round.status === 'DRAFT')
  const canDrag = canReorder && search.trim() === ''

  const players = useMemo(() => {
    const query = search.trim().toLowerCase()
    const sorted = [...snapshot.players].sort((left, right) => {
      if (teamMode) {
        const leftTeam = snapshot.teams.find((team) => team.id === left.teamId)
        const rightTeam = snapshot.teams.find((team) => team.id === right.teamId)

        if ((leftTeam?.tpn ?? 0) !== (rightTeam?.tpn ?? 0)) {
          return (leftTeam?.tpn ?? 0) - (rightTeam?.tpn ?? 0)
        }

        return (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0)
      }

      return (left.tpn ?? 0) - (right.tpn ?? 0)
    })

    return query === ''
      ? sorted
      : sorted.filter((player) =>
          `${player.firstName} ${player.lastName} ${player.federation} ${player.fideId ?? ''}`
            .toLowerCase()
            .includes(query)
        )
  }, [search, snapshot.players, snapshot.teams, teamMode])

  const teamOf = (player: PlayerRecord): TeamRecord | undefined =>
    snapshot.teams.find((team) => team.id === player.teamId)

  const reorder = async (targetId: string): Promise<void> => {
    if (draggedId === null || draggedId === targetId) {
      return
    }

    const dragged = snapshot.players.find((player) => player.id === draggedId)

    if (dragged === undefined) {
      return
    }

    try {
      if (teamMode) {
        const target = snapshot.players.find((player) => player.id === targetId)

        if (
          target === undefined ||
          dragged.teamId === null ||
          target.teamId !== dragged.teamId
        ) {
          return
        }

        const roster = snapshot.players
          .filter((player) => player.teamId === dragged.teamId)
          .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
        const from = roster.findIndex((player) => player.id === draggedId)
        const to = roster.findIndex((player) => player.id === targetId)
        const next = [...roster]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        unwrap(
          await window.arbiterDesk.players.reorder({
            kind: 'ROSTER',
            teamId: dragged.teamId,
            orderedIds: next.map((player) => player.id)
          })
        )
      } else {
        const ordered = [...snapshot.players].sort(
          (left, right) => (left.tpn ?? 0) - (right.tpn ?? 0)
        )
        const from = ordered.findIndex((player) => player.id === draggedId)
        const to = ordered.findIndex((player) => player.id === targetId)
        const next = [...ordered]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        unwrap(
          await window.arbiterDesk.players.reorder({
            kind: 'TPN',
            orderedIds: next.map((player) => player.id)
          })
        )
      }

      await refresh()
      notify('Ordine aggiornato.')
    } catch (error) {
      notify(errorMessage(error), 'error')
    } finally {
      setDraggedId(null)
    }
  }

  const deletePlayer = async (player: PlayerRecord): Promise<void> => {
    if (!window.confirm(`Eliminare ${player.firstName} ${player.lastName}?`)) {
      return
    }

    try {
      unwrap(await window.arbiterDesk.players.delete(player.id))
      await refresh()
      notify('Giocatore eliminato.')
    } catch (error) {
      notify(errorMessage(error), 'error')
    }
  }

  return (
    <div className="grid gap-5">
      <Panel className="p-5">
        <SectionTitle
          title={teamMode ? 'Giocatori e roster' : 'Giocatori iscritti'}
          description={
            teamMode
              ? 'Roster illimitato con titolari e riserve. Trascina una riga per riordinare il roster della stessa squadra.'
              : 'TPN modificabile prima della pubblicazione del Turno 1. Trascina una riga per riordinare.'
          }
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => {
                  setQuick(true)
                  setCreating(true)
                }}
                variant="primary"
              >
                <Plus size={14} />
                Inserimento rapido
              </Button>
              <Button
                onClick={() => {
                  setQuick(false)
                  setCreating(true)
                }}
              >
                <UserRound size={14} />
                Nuovo giocatore
              </Button>
            </div>
          }
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 text-slate-600" size={15} />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cerca per nome, federazione o FIDE ID…"
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            <Badge>{players.length} visualizzati</Badge>
            {canReorder ? <Badge tone="emerald">Riordino attivo</Badge> : <Badge tone="amber">Ordine bloccato</Badge>}
          </div>
        </div>

        <div className="mt-4 max-h-[62vh] overflow-auto rounded-xl border border-white/5">
          {players.length === 0 ? (
            <EmptyState
              icon={teamMode ? <Users size={28} /> : <UserRound size={28} />}
              title="Nessun giocatore"
              body={
                teamMode
                  ? 'Aggiungi i giocatori alle squadre. Le riserve possono superare il numero di scacchiere.'
                  : 'Inserisci almeno due giocatori per poter attivare il torneo.'
              }
            />
          ) : (
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-surface-900/95 text-[10px] uppercase tracking-[0.12em] text-slate-500">
                <tr>
                  <th className="w-8 px-3 py-2.5" />
                  <th className="px-3 py-2.5">TPN</th>
                  <th className="px-3 py-2.5">Giocatore</th>
                  {teamMode ? <th className="px-3 py-2.5">Squadra</th> : null}
                  {teamMode ? <th className="px-3 py-2.5">Roster</th> : null}
                  <th className="px-3 py-2.5">Titolo</th>
                  <th className="px-3 py-2.5">Elo</th>
                  <th className="px-3 py-2.5">Fed.</th>
                  <th className="px-3 py-2.5">Stato</th>
                  <th className="px-3 py-2.5 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {players.map((player) => (
                  <tr
                    key={player.id}
                    draggable={canDrag}
                    onDragStart={() => setDraggedId(player.id)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => void reorder(player.id)}
                    className="bg-surface-950/20 transition hover:bg-white/[0.025]"
                  >
                    <td className="px-3 py-2.5 text-slate-600">
                      {canDrag ? <GripVertical size={14} /> : null}
                    </td>
                    <td className="numeric px-3 py-2.5 text-xs text-slate-300">
                      {teamMode ? '—' : player.tpn ?? '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="text-xs font-medium text-slate-100">
                        {player.lastName} {player.firstName}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-600">
                        {player.fideId === null ? 'Nessun FIDE ID' : player.fideId}
                        {player.birthYear === null ? '' : ` · ${player.birthYear}`}
                      </p>
                    </td>
                    {teamMode ? (
                      <td className="px-3 py-2.5 text-xs text-slate-300">
                        {teamOf(player)?.name ?? '—'}
                      </td>
                    ) : null}
                    {teamMode ? (
                      <td className="numeric px-3 py-2.5 text-xs text-slate-400">
                        {player.rosterOrder ?? '—'}
                      </td>
                    ) : null}
                    <td className="px-3 py-2.5 text-xs text-slate-400">{player.titleCategory}</td>
                    <td className="numeric px-3 py-2.5 text-xs text-slate-300">
                      {player.eloFide > 0 ? player.eloFide : player.eloFsi}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-slate-400">{player.federation}</td>
                    <td className="px-3 py-2.5">
                      {player.isActive ? (
                        <Badge tone="emerald">Attivo</Badge>
                      ) : (
                        <Badge tone="amber">Inattivo</Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          className="px-2 py-1"
                          onClick={() => setEditing(player)}
                          aria-label="Modifica giocatore"
                        >
                          <Pencil size={13} />
                        </Button>
                        <Button
                          variant="ghost"
                          className="px-2 py-1 text-rose-300 hover:text-rose-200"
                          onClick={() => void deletePlayer(player)}
                          aria-label="Elimina giocatore"
                        >
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>

      {creating ? (
        <Modal
          title={quick ? 'Inserimento rapido' : 'Nuovo giocatore'}
          description={
            quick
              ? 'Invio salva e riapre subito un nuovo record mantenendo squadra, titolo ed Elo.'
              : 'Tutti i campi dello schema sono disponibili.'
          }
          onClose={() => setCreating(false)}
          wide
        >
          <PlayerForm
            player={null}
            quick={quick}
            onClose={() => setCreating(false)}
            onSaved={(keepOpen) => {
              if (!keepOpen) {
                setCreating(false)
              }
            }}
          />
        </Modal>
      ) : null}

      {editing !== null ? (
        <Modal
          title={`Modifica ${editing.firstName} ${editing.lastName}`}
          description="Le modifiche vengono registrate nell’audit log e i medi Elo vengono ricalcolati."
          onClose={() => setEditing(null)}
          wide
        >
          <PlayerForm
            player={editing}
            quick={false}
            onClose={() => setEditing(null)}
            onSaved={() => setEditing(null)}
          />
        </Modal>
      ) : null}
    </div>
  )
}

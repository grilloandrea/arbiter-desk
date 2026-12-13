import { randomUUID } from 'node:crypto'
import type {
  PlayerDraft,
  PlayerRecord,
  PlayerUpdateInput,
  ReorderInput,
  TournamentRecord,
  TournamentUpdatedEvent,
  TransferPlayerInput
} from '../../shared/domain'
import {
  getTournament,
  hasPublishedRound
} from '../db/repositories/tournamentRepository'
import {
  deletePlayer,
  getPlayer,
  insertPlayer,
  listPlayers,
  nextIndividualTpn,
  nextRosterOrder,
  playerHasGames,
  reorderPlayerTpns,
  reorderRoster,
  updatePlayer
} from '../db/repositories/playerRepository'
import {
  getTeam,
  recalculateTeamAverage
} from '../db/repositories/teamRepository'
import { AppError } from '../errors'
import type { TournamentSession } from './tournamentSession'

function tournamentStarted(tournament: TournamentRecord): boolean {
  return tournament.status !== 'SETUP'
}

export class PlayerService {
  constructor(
    private readonly session: TournamentSession,
    private readonly broadcast: (event: TournamentUpdatedEvent) => void
  ) {}

  private emit(
    tournamentId: string,
    revision: number,
    scope: TournamentUpdatedEvent['scope'],
    reason: string
  ): void {
    this.broadcast({ tournamentId, revision, scope, reason })
  }

  private async context(): Promise<{
    tournament: TournamentRecord
    players: readonly PlayerRecord[]
    started: boolean
    locked: boolean
  }> {
    return this.session.read((database) => {
      const tournament = getTournament(database)

      return {
        tournament,
        players: listPlayers(database),
        started: tournamentStarted(tournament),
        locked: hasPublishedRound(database)
      }
    })
  }

  private async assertTeam(teamId: string): Promise<void> {
    await this.session.read((database) => {
      try {
        getTeam(database, teamId)
      } catch {
        throw new AppError('TEAM_NOT_FOUND', 'Selected team does not exist')
      }
    })
  }

  async create(draft: PlayerDraft): Promise<{ revision: number; tournamentId: string }> {
    const context = await this.context()
    const { tournament } = context

    if (tournament.mode === 'INDIVIDUAL') {
      if (draft.teamId !== null && draft.teamId !== undefined) {
        throw new AppError('INVALID_TEAM', 'Individual players cannot belong to a team')
      }
    } else {
      if (draft.teamId === null || draft.teamId === undefined) {
        throw new AppError('TEAM_REQUIRED', 'Team players require a team')
      }

      await this.assertTeam(draft.teamId)
    }

    const result = await this.session.mutate(
      'PLAYER_CREATED',
      'PLAYER',
      null,
      { draft },
      ({ database, tournamentId, now }) => {
        let tpn: number | null = null
        let rosterOrder: number | null = null
        let teamId: string | null = null

        if (tournament.mode === 'INDIVIDUAL') {
          tpn = draft.tpn ?? nextIndividualTpn(database)

          if (context.players.some((player) => player.tpn === tpn)) {
            throw new AppError('DUPLICATE_TPN', `TPN ${tpn} is already in use`)
          }
        } else {
          teamId = draft.teamId ?? null
          const currentTeamId = teamId as string
          rosterOrder = draft.rosterOrder ?? nextRosterOrder(database, currentTeamId)

          if (
            context.players.some(
              (player) =>
                player.teamId === currentTeamId && player.rosterOrder === rosterOrder
            )
          ) {
            throw new AppError(
              'DUPLICATE_ROSTER_ORDER',
              `Roster order ${rosterOrder} is already in use`
            )
          }
        }

        const player: PlayerRecord = {
          id: randomUUID(),
          tournamentId,
          teamId,
          tpn,
          rosterOrder,
          firstName: draft.firstName,
          lastName: draft.lastName,
          gender: draft.gender,
          birthYear: draft.birthYear,
          titleCategory: draft.titleCategory,
          eloFide: draft.eloFide,
          eloFsi: draft.eloFsi,
          federation: draft.federation,
          fideId: draft.fideId,
          isActive: draft.isActive,
          pausedRounds: draft.pausedRounds,
          createdAt: now,
          updatedAt: now
        }

        insertPlayer(database, player)

        if (teamId !== null) {
          recalculateTeamAverage(database, teamId, tournament.boardsPerTeam)
        }

        return player.id
      }
    )

    this.emit(result.tournamentId, result.revision, 'PLAYERS', 'PLAYER_CREATED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async update(input: PlayerUpdateInput): Promise<{
    revision: number
    tournamentId: string
  }> {
    const context = await this.context()
    const { tournament } = context
    const existing = await this.session.read((database) => getPlayer(database, input.id))
    const transfer = existing.teamId !== (input.teamId ?? null)

    if (context.locked && existing.tpn !== (input.tpn ?? existing.tpn)) {
      throw new AppError('TPN_LOCKED', 'TPN cannot change after round 1 is published')
    }

    if (transfer && context.started && input.confirmTransfer !== true) {
      throw new AppError(
        'TRANSFER_REQUIRES_CONFIRMATION',
        'Moving a player after the tournament started requires explicit confirmation'
      )
    }

    if (transfer && context.started) {
      await this.session.snapshot('RETROACTIVE_CORRECTION')
    }

    if (tournament.mode === 'INDIVIDUAL' && input.teamId !== null && input.teamId !== undefined) {
      throw new AppError('INVALID_TEAM', 'Individual players cannot belong to a team')
    }

    if (tournament.mode === 'TEAM') {
      if (input.teamId === null || input.teamId === undefined) {
        throw new AppError('TEAM_REQUIRED', 'Team players require a team')
      }

      await this.assertTeam(input.teamId)
    }

    const result = await this.session.mutate(
      'PLAYER_UPDATED',
      'PLAYER',
      input.id,
      { draft: input },
      ({ database, now }) => {
        const tpn =
          tournament.mode === 'INDIVIDUAL'
            ? input.tpn ?? existing.tpn ?? nextIndividualTpn(database)
            : null
        const teamId = tournament.mode === 'TEAM' ? input.teamId ?? null : null
        const rosterOrder =
          tournament.mode === 'TEAM'
            ? input.rosterOrder ??
              existing.rosterOrder ??
              nextRosterOrder(database, teamId as string)
            : null

        if (
          tournament.mode === 'INDIVIDUAL' &&
          tpn !== null &&
          context.players.some((player) => player.id !== input.id && player.tpn === tpn)
        ) {
          throw new AppError('DUPLICATE_TPN', `TPN ${tpn} is already in use`)
        }

        if (
          tournament.mode === 'TEAM' &&
          teamId !== null &&
          rosterOrder !== null &&
          context.players.some(
            (player) =>
              player.id !== input.id &&
              player.teamId === teamId &&
              player.rosterOrder === rosterOrder
          )
        ) {
          throw new AppError(
            'DUPLICATE_ROSTER_ORDER',
            `Roster order ${rosterOrder} is already in use`
          )
        }

        updatePlayer(
          database,
          input.id,
          {
            ...input,
            tpn,
            teamId,
            rosterOrder
          },
          now
        )

        if (existing.teamId !== null) {
          recalculateTeamAverage(database, existing.teamId, tournament.boardsPerTeam)
        }

        if (teamId !== null && teamId !== existing.teamId) {
          recalculateTeamAverage(database, teamId, tournament.boardsPerTeam)
        }

        return input.id
      }
    )

    this.emit(result.tournamentId, result.revision, 'PLAYERS', 'PLAYER_UPDATED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async transfer(input: TransferPlayerInput): Promise<{
    revision: number
    tournamentId: string
  }> {
    const context = await this.context()
    const { tournament } = context
    const existing = await this.session.read((database) => getPlayer(database, input.playerId))

    if (tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_TRANSFER', 'Transfers apply to team tournaments only')
    }

    if (existing.teamId === input.teamId) {
      throw new AppError('NO_CHANGE', 'Player already belongs to this team')
    }

    if (context.started && !input.confirmHistoryChange) {
      throw new AppError(
        'TRANSFER_REQUIRES_CONFIRMATION',
        'Transfer after the tournament started requires explicit confirmation'
      )
    }

    await this.assertTeam(input.teamId)

    if (context.started) {
      await this.session.snapshot('RETROACTIVE_CORRECTION')
    }

    const result = await this.session.mutate(
      'PLAYER_TRANSFERRED',
      'PLAYER',
      input.playerId,
      { fromTeamId: existing.teamId, toTeamId: input.teamId },
      ({ database, now }) => {
        const rosterOrder =
          input.rosterOrder ?? nextRosterOrder(database, input.teamId)

        updatePlayer(
          database,
          input.playerId,
          {
            firstName: existing.firstName,
            lastName: existing.lastName,
            gender: existing.gender,
            birthYear: existing.birthYear,
            titleCategory: existing.titleCategory,
            eloFide: existing.eloFide,
            eloFsi: existing.eloFsi,
            federation: existing.federation,
            fideId: existing.fideId,
            isActive: existing.isActive,
            pausedRounds: existing.pausedRounds,
            teamId: input.teamId,
            rosterOrder,
            tpn: null
          },
          now
        )

        if (existing.teamId !== null) {
          recalculateTeamAverage(database, existing.teamId, tournament.boardsPerTeam)
        }

        recalculateTeamAverage(database, input.teamId, tournament.boardsPerTeam)
      }
    )

    this.emit(result.tournamentId, result.revision, 'PLAYERS', 'PLAYER_TRANSFERRED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async delete(playerId: string): Promise<{ revision: number; tournamentId: string }> {
    const existing = await this.session.read((database) => {
      const player = getPlayer(database, playerId)

      if (playerHasGames(database, playerId)) {
        throw new AppError('PLAYER_HAS_HISTORY', 'Players with recorded games cannot be deleted')
      }

      return player
    })
    const tournament = await this.session.getTournament()
    await this.session.snapshot('DESTRUCTIVE_OPERATION')
    const result = await this.session.mutate(
      'PLAYER_DELETED',
      'PLAYER',
      playerId,
      { playerId },
      ({ database }) => {
        deletePlayer(database, playerId)

        if (existing.teamId !== null) {
          recalculateTeamAverage(database, existing.teamId, tournament.boardsPerTeam)
        }
      }
    )

    this.emit(result.tournamentId, result.revision, 'PLAYERS', 'PLAYER_DELETED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async reorder(input: ReorderInput): Promise<{ revision: number; tournamentId: string }> {
    const context = await this.context()

    if (context.locked) {
      throw new AppError(
        'ORDER_LOCKED',
        'TPN and roster order cannot change after round 1 is published'
      )
    }

    const result = await this.session.mutate(
      'PLAYERS_REORDERED',
      'PLAYER',
      null,
      { kind: input.kind, orderedIds: input.orderedIds },
      ({ database }) => {
        if (input.kind === 'TPN') {
          if (context.tournament.mode !== 'INDIVIDUAL') {
            throw new AppError('INVALID_ORDER_SCOPE', 'TPN reorder applies to individual tournaments')
          }

          const currentIds = context.players.map((player) => player.id).sort()
          const requestedIds = [...input.orderedIds].sort()

          if (
            currentIds.length !== requestedIds.length ||
            currentIds.some((id, index) => id !== requestedIds[index])
          ) {
            throw new AppError('INVALID_ORDER', 'Reorder must include every player exactly once')
          }

          reorderPlayerTpns(database, input.orderedIds)
          return
        }

        const team = getTeam(database, input.teamId)
        const teamPlayers = context.players.filter((player) => player.teamId === input.teamId)
        const currentIds = teamPlayers.map((player) => player.id).sort()
        const requestedIds = [...input.orderedIds].sort()

        if (
          currentIds.length !== requestedIds.length ||
          currentIds.some((id, index) => id !== requestedIds[index])
        ) {
          throw new AppError('INVALID_ORDER', 'Reorder must include every team player exactly once')
        }

        reorderRoster(database, input.teamId, input.orderedIds)
        recalculateTeamAverage(database, team.id, context.tournament.boardsPerTeam)
      }
    )

    this.emit(result.tournamentId, result.revision, 'PLAYERS', 'PLAYERS_REORDERED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }
}

import { randomUUID } from 'node:crypto'
import type {
  TeamDraft,
  TeamRecord,
  TeamUpdateInput,
  TournamentUpdatedEvent
} from '../../shared/domain'
import {
  getTournament,
  hasPublishedRound
} from '../db/repositories/tournamentRepository'
import {
  deleteTeam,
  getTeam,
  insertTeam,
  listTeams,
  nextTeamTpn,
  recalculateTeamAverage,
  reorderTeams,
  teamHasMatches,
  teamHasPlayers,
  updateTeam
} from '../db/repositories/teamRepository'
import { AppError } from '../errors'
import type { TournamentSession } from './tournamentSession'

export class TeamService {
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
    tournament: Awaited<ReturnType<TournamentSession['getTournament']>>
    teams: readonly TeamRecord[]
    locked: boolean
  }> {
    return this.session.read((database) => ({
      tournament: getTournament(database),
      teams: listTeams(database),
      locked: hasPublishedRound(database)
    }))
  }

  async create(draft: TeamDraft): Promise<{ revision: number; tournamentId: string }> {
    const context = await this.context()

    if (context.tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_MODE', 'Teams are only available in team tournaments')
    }

    const result = await this.session.mutate(
      'TEAM_CREATED',
      'TEAM',
      null,
      { draft },
      ({ database, tournamentId, now }) => {
        const tpn = draft.tpn ?? nextTeamTpn(database)

        if (context.teams.some((team) => team.tpn === tpn)) {
          throw new AppError('DUPLICATE_TPN', `Team TPN ${tpn} is already in use`)
        }

        const team: TeamRecord = {
          id: randomUUID(),
          tournamentId,
          tpn,
          name: draft.name,
          club: draft.club,
          averageElo: 0,
          averageEloSum: 0,
          averageEloCount: 0,
          isWithdrawn: draft.isWithdrawn,
          pausedRounds: draft.pausedRounds,
          createdAt: now
        }

        insertTeam(database, team)
        recalculateTeamAverage(database, team.id, context.tournament.boardsPerTeam)
        return team.id
      }
    )

    this.emit(result.tournamentId, result.revision, 'TEAMS', 'TEAM_CREATED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async update(input: TeamUpdateInput): Promise<{ revision: number; tournamentId: string }> {
    const context = await this.context()

    if (context.tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_MODE', 'Teams are only available in team tournaments')
    }

    const existing = await this.session.read((database) => getTeam(database, input.id))
    const tpn = input.tpn ?? existing.tpn

    if (context.locked && tpn !== existing.tpn) {
      throw new AppError('TPN_LOCKED', 'Team TPN cannot change after round 1 is published')
    }

    if (context.teams.some((team) => team.id !== input.id && team.tpn === tpn)) {
      throw new AppError('DUPLICATE_TPN', `Team TPN ${tpn} is already in use`)
    }

    const result = await this.session.mutate(
      'TEAM_UPDATED',
      'TEAM',
      input.id,
      { draft: input },
      ({ database }) => {
        updateTeam(database, input.id, { ...input, tpn })
        recalculateTeamAverage(database, input.id, context.tournament.boardsPerTeam)
      }
    )

    this.emit(result.tournamentId, result.revision, 'TEAMS', 'TEAM_UPDATED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async delete(teamId: string): Promise<{ revision: number; tournamentId: string }> {
    await this.session.read((database) => {
      getTeam(database, teamId)

      if (teamHasPlayers(database, teamId)) {
        throw new AppError('TEAM_HAS_PLAYERS', 'Remove or transfer the team roster first')
      }

      if (teamHasMatches(database, teamId)) {
        throw new AppError('TEAM_HAS_HISTORY', 'Teams with recorded matches cannot be deleted')
      }
    })

    await this.session.snapshot('DESTRUCTIVE_OPERATION')
    const result = await this.session.mutate(
      'TEAM_DELETED',
      'TEAM',
      teamId,
      { teamId },
      ({ database }) => {
        deleteTeam(database, teamId)
      }
    )

    this.emit(result.tournamentId, result.revision, 'TEAMS', 'TEAM_DELETED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }

  async reorder(orderedIds: readonly string[]): Promise<{
    revision: number
    tournamentId: string
  }> {
    const context = await this.context()

    if (context.tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_MODE', 'Teams are only available in team tournaments')
    }

    if (context.locked) {
      throw new AppError('ORDER_LOCKED', 'Team TPN cannot change after round 1 is published')
    }

    if (orderedIds.length === 0) {
      throw new AppError('INVALID_ORDER', 'Reorder requires at least one team')
    }

    const currentIds = context.teams.map((team) => team.id).sort()
    const requestedIds = [...orderedIds].sort()

    if (
      currentIds.length !== requestedIds.length ||
      currentIds.some((id, index) => id !== requestedIds[index])
    ) {
      throw new AppError('INVALID_ORDER', 'Reorder must include every team exactly once')
    }

    const result = await this.session.mutate(
      'TEAMS_REORDERED',
      'TEAM',
      null,
      { orderedIds },
      ({ database }) => {
        reorderTeams(database, orderedIds)
      }
    )

    this.emit(result.tournamentId, result.revision, 'TEAMS', 'TEAMS_REORDERED')
    return { revision: result.revision, tournamentId: result.tournamentId }
  }
}

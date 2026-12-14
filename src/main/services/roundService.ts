import { randomUUID } from 'node:crypto'
import type {
  AvailabilityInput,
  AcknowledgeWarningInput,
  BoardResultInput,
  GameResult,
  GenerateRoundInput,
  InvertMatchInput,
  MatchByeType,
  MatchForfeitInput,
  MatchOrigin,
  MutationResult,
  PlayerRecord,
  RoundDetailView,
  RoundGameView,
  RoundManagerState,
  RoundMatchView,
  RoundOverview,
  RoundParticipantView,
  RoundResultInput,
  RoundStandingsView,
  RoundStateRequest,
  RoundWarningView,
  SaveDraftPairingsInput,
  SaveLineupsInput,
  StandingRowView,
  TournamentRecord,
  TournamentUpdatedEvent
} from '../../shared/domain'
import type { PrintFilter } from '../../shared/print'
import type {
  ProjectorPairingsView,
  ProjectorRoundOverview,
  ProjectorScope,
  ProjectorStandingRowView,
  ProjectorStandingsView,
  ProjectorTournamentView
} from '../../shared/projector'
import {
  describePrintFilter,
  matchesPrintFilter,
  normalizePrintFilter
} from '../../core/print/filters'
import { hashCanonical } from '../../core/utils/canonical'
import { generateBergerSchedule } from '../../core/pairing/berger'
import { buildTeamGames, selectTeamFormation } from '../../core/pairing/teamBoards'
import { calculateStandings } from '../../core/standings/standings'
import type { PairingParticipant, PairingResult } from '../../core/types'
import { analyzeRound } from '../../core/rounds/analysis'
import { normalizeDraftPairings, validateDraftPairings } from '../../core/rounds/draft'
import { buildRoundHistory } from '../../core/rounds/history'
import { scoreMatch } from '../../core/rounds/score'
import type {
  MatchScore,
  RoundWarningDetail
} from '../../core/rounds/types'
import { AppError } from '../errors'
import type { SqliteDatabase } from '../db/connection'
import {
  acknowledgeWarningRow,
  deleteGamesForMatch,
  deleteRoundContent,
  deleteRoundWarnings,
  insertGameRow,
  insertMatchRow,
  insertRoundRow,
  insertWarningRow,
  listGameRows,
  listMatchRows,
  updateGameResult,
  updateMatchShape,
  updateMatchTotals,
  updateRoundGenerated,
  updateRoundStatus,
  type GameRow,
  type MatchRow,
  type RoundRow
} from '../db/repositories/roundRepository'
import { updatePlayerAvailability } from '../db/repositories/playerRepository'
import { updateTeamAvailability } from '../db/repositories/teamRepository'
import { updateTournamentStatus } from '../db/repositories/tournamentRepository'
import type { PairingRunner } from './pairingRunner'
import {
  entryRoundFor,
  gameResult,
  loadTournamentData,
  matchByeType,
  matchHasPending,
  matchOrigin,
  roundStatus,
  toMatchScoreInput,
  toStandingsConfig,
  toStandingsMatch,
  toStandingsRounds,
  type LoadedMatch,
  type LoadedRound,
  type LoadedTournament
} from './roundData'
import type { TournamentSession } from './tournamentSession'

const BERGER_ENGINE_VERSION = 'BERGER_V1'

interface PlannedGame {
  readonly boardNumber: number
  readonly whitePlayerId: string | null
  readonly blackPlayerId: string | null
  readonly result: GameResult
}

interface PlannedMatch {
  readonly tableNumber: number
  readonly whiteEntityId: string
  readonly blackEntityId: string | null
  readonly byeType: MatchByeType
  readonly origin: MatchOrigin
  readonly isManual: boolean
  readonly games: readonly PlannedGame[]
  readonly forfeitWinnerEntityId?: string | null
  readonly requestedByePointsX2?: number
}

interface PersistentWarning {
  readonly code: string
  readonly severity: 'INFO' | 'WARNING'
  readonly message: string
  readonly entityIds: readonly string[]
  readonly tableNumber: number | null
}

interface PlannedRound {
  readonly plans: readonly PlannedMatch[]
  readonly lateRequestedByes: readonly { entityId: string; roundNumber: number }[]
  readonly warnings: readonly PersistentWarning[]
  readonly engineVersion: string
  readonly inputHash: string
}

function nameOf(player: PlayerRecord | undefined): string {
  if (player === undefined) {
    return '—'
  }

  return `${player.lastName} ${player.firstName}`.trim()
}

function roundStatusOrThrow(row: RoundRow | null, roundNumber: number): RoundRow {
  if (row === null) {
    throw new AppError('ROUND_NOT_FOUND', `Round ${roundNumber} does not exist`)
  }

  return row
}

function ensureActive(tournament: TournamentRecord): void {
  if (tournament.status !== 'ACTIVE') {
    throw new AppError(
      'TOURNAMENT_NOT_ACTIVE',
      'The tournament must be ACTIVE before pairings or results can be managed'
    )
  }
}

function scorePlan(tournament: TournamentRecord, plan: PlannedMatch): MatchScore {
  return scoreMatch({
    mode: tournament.mode,
    byeType: plan.byeType,
    whiteEntityId: plan.whiteEntityId,
    blackEntityId: plan.blackEntityId,
    result:
      plan.games.length > 0
        ? plan.games[0]?.result
        : plan.byeType === 'NONE'
          ? 'PENDING'
          : undefined,
    games: plan.games,
    forfeitWinnerEntityId: plan.forfeitWinnerEntityId,
    byePointsMode: tournament.byePointsMode,
    requestedByePointsX2: plan.requestedByePointsX2,
    boardsPerTeam: tournament.boardsPerTeam,
    scoringGame: tournament.scoringGame,
    scoringMatch: tournament.scoringMatch
  })
}

function lineupsFromMatch(
  match: LoadedMatch,
  boardsPerTeam: number
): { home: (string | null)[]; away: (string | null)[] } {
  const home: (string | null)[] = Array.from({ length: boardsPerTeam }, () => null)
  const away: (string | null)[] = Array.from({ length: boardsPerTeam }, () => null)

  for (const game of match.games) {
    const index = game.board_number - 1

    if (index < 0 || index >= boardsPerTeam) {
      continue
    }

    if (game.board_number % 2 === 1) {
      home[index] = game.white_player_id
      away[index] = game.black_player_id
    } else {
      home[index] = game.black_player_id
      away[index] = game.white_player_id
    }
  }

  return { home, away }
}

function planFromLoaded(match: LoadedMatch): PlannedMatch {
  return {
    tableNumber: match.row.table_number,
    whiteEntityId: match.row.white_entity_id,
    blackEntityId: match.row.black_entity_id,
    byeType: matchByeType(match.row),
    origin: matchOrigin(match.row),
    isManual: match.row.is_manual === 1,
    games: match.games.map((game) => ({
      boardNumber: game.board_number,
      whitePlayerId: game.white_player_id,
      blackPlayerId: game.black_player_id,
      result: gameResult(game)
    }))
  }
}

function sameWarning(left: PersistentWarning, right: PersistentWarning): boolean {
  return (
    left.code === right.code &&
    left.tableNumber === right.tableNumber &&
    [...left.entityIds].sort().join('\u0000') ===
      [...right.entityIds].sort().join('\u0000')
  )
}

function dedupeWarnings(warnings: readonly PersistentWarning[]): PersistentWarning[] {
  const result: PersistentWarning[] = []

  for (const warning of warnings) {
    if (!result.some((existing) => sameWarning(existing, warning))) {
      result.push(warning)
    }
  }

  return result
}

export class RoundService {
  constructor(
    private readonly session: TournamentSession,
    private readonly broadcast: (event: TournamentUpdatedEvent) => void,
    private readonly runner: PairingRunner
  ) {}

  private emit(
    tournamentId: string,
    revision: number,
    reason: string,
    roundNumber?: number
  ): void {
    this.broadcast({
      tournamentId,
      revision,
      scope: 'ROUNDS',
      reason,
      ...(roundNumber === undefined ? {} : { roundNumber })
    })
  }

  private historyParticipants(
    context: LoadedTournament,
    _roundNumber: number
  ): {
    id: string
    tpn: number
    displayName: string
    isActive: boolean
    isWithdrawn: boolean
    pausedRounds: readonly number[]
    entryRound: number
  }[] {
    const generatedRounds = context.rounds
      .filter((round) => round.row.status !== 'DRAFT')
      .map((round) => ({ generated_at: round.row.generated_at }))

    if (context.tournament.mode === 'INDIVIDUAL') {
      return context.players
        .filter((player) => player.tpn !== null)
        .map((player) => ({
          id: player.id,
          tpn: player.tpn as number,
          displayName: nameOf(player),
          isActive: player.isActive,
          isWithdrawn: false,
          pausedRounds: player.pausedRounds,
          entryRound: entryRoundFor(player.createdAt, generatedRounds)
        }))
    }

    return context.teams.map((team) => ({
      id: team.id,
      tpn: team.tpn,
      displayName: team.name,
      isActive: true,
      isWithdrawn: team.isWithdrawn,
      pausedRounds: team.pausedRounds,
      entryRound: entryRoundFor(team.createdAt, generatedRounds)
    }))
  }

  private historyFor(context: LoadedTournament, roundNumber: number) {
    const participants = this.historyParticipants(context, roundNumber).filter(
      (participant) => participant.entryRound <= roundNumber
    )
    const config = toStandingsConfig(context.tournament)

    return buildRoundHistory({
      roundNumber,
      pairingConfig: {
        mode: context.tournament.mode,
        totalRounds: context.tournament.totalRounds,
        byePointsMode: context.tournament.byePointsMode,
        initialColor: context.tournament.initialColor,
        boardsPerTeam: context.tournament.boardsPerTeam,
        allowLastRoundColorExceptions: true
      },
      standingsConfig: config,
      participants,
      rounds: context.rounds.map((round) => ({
        roundNumber: round.row.round_number,
        status: roundStatus(round.row),
        matches: round.matches.map((match) =>
          toStandingsMatch(match, context.tournament.mode)
        )
      }))
    })
  }

  private defaultLineup(
    players: readonly PlayerRecord[],
    teamId: string,
    roundNumber: number,
    boardsPerTeam: number,
    enforceBoardOrder: boolean
  ): (string | null)[] {
    const roster = players
      .filter(
        (player) =>
          player.teamId === teamId &&
          player.rosterOrder !== null &&
          player.rosterOrder >= 1
      )
      .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      .map((player) => ({
        id: player.id,
        rosterOrder: player.rosterOrder as number,
        elo: player.eloFide > 0 ? player.eloFide : player.eloFsi,
        isActive:
          player.isActive && !player.pausedRounds.includes(roundNumber)
      }))

    return [
      ...selectTeamFormation({
        roster,
        boardsPerTeam,
        enforceBoardOrder
      })
    ]
  }

  private plannedGamesForTeam(
    context: LoadedTournament,
    roundNumber: number,
    homeTeamId: string,
    awayTeamId: string,
    homeLineup?: readonly (string | null)[],
    awayLineup?: readonly (string | null)[]
  ): PlannedGame[] {
    const tournament = context.tournament
    const home =
      homeLineup === undefined
        ? this.defaultLineup(
            context.players,
            homeTeamId,
            roundNumber,
            tournament.boardsPerTeam,
            tournament.enforceBoardOrder
          )
        : [...homeLineup]
    const away =
      awayLineup === undefined
        ? this.defaultLineup(
            context.players,
            awayTeamId,
            roundNumber,
            tournament.boardsPerTeam,
            tournament.enforceBoardOrder
          )
        : [...awayLineup]

    return buildTeamGames({
      boardsPerTeam: tournament.boardsPerTeam,
      homeLineup: home,
      awayLineup: away
    }).map((game) => ({
      boardNumber: game.boardNumber,
      whitePlayerId: game.whitePlayerId,
      blackPlayerId: game.blackPlayerId,
      result: game.result
    }))
  }

  private planFromPair(
    context: LoadedTournament,
    roundNumber: number,
    tableNumber: number,
    whiteEntityId: string,
    blackEntityId: string
  ): PlannedMatch {
    if (context.tournament.mode === 'INDIVIDUAL') {
      return {
        tableNumber,
        whiteEntityId,
        blackEntityId,
        byeType: 'NONE',
        origin: 'ENGINE',
        isManual: false,
        games: [
          {
            boardNumber: 1,
            whitePlayerId: whiteEntityId,
            blackPlayerId: blackEntityId,
            result: 'PENDING'
          }
        ]
      }
    }

    return {
      tableNumber,
      whiteEntityId,
      blackEntityId,
      byeType: 'NONE',
      origin: 'ENGINE',
      isManual: false,
      games: this.plannedGamesForTeam(
        context,
        roundNumber,
        whiteEntityId,
        blackEntityId
      )
    }
  }

  private requestedByePlan(
    entityId: string,
    tableNumber: number,
    origin: MatchOrigin,
    pointsX2?: number
  ): PlannedMatch {
    return {
      tableNumber,
      whiteEntityId: entityId,
      blackEntityId: null,
      byeType: 'REQUESTED_BYE',
      origin,
      isManual: false,
      games: [],
      ...(pointsX2 === undefined ? {} : { requestedByePointsX2: pointsX2 })
    }
  }

  private buildSwissPlan(
    context: LoadedTournament,
    roundNumber: number,
    result: PairingResult
  ): PlannedRound {
    const plans: PlannedMatch[] = result.pairs.map((pair) =>
      this.planFromPair(
        context,
        roundNumber,
        pair.tableNumber,
        pair.whiteEntityId,
        pair.blackEntityId
      )
    )
    const engineWarnings: PersistentWarning[] = []

    for (const pair of result.pairs) {
      for (const warning of pair.warnings) {
        engineWarnings.push({
          code: warning.code,
          severity: warning.severity,
          message: warning.message,
          entityIds: [...warning.entityIds],
          tableNumber: pair.tableNumber
        })
      }
    }

    if (result.pairingBye !== null) {
      const tableNumber = plans.length + 1
      plans.push({
        tableNumber,
        whiteEntityId: result.pairingBye.entityId,
        blackEntityId: null,
        byeType: 'PAIRING_BYE',
        origin: 'ENGINE',
        isManual: false,
        games: []
      })
    }

    const lateRequestedByes: { entityId: string; roundNumber: number }[] = []

    for (const bye of result.requestedByes) {
      if (bye.roundNumber === roundNumber) {
        plans.push(
          this.requestedByePlan(
            bye.entityId,
            plans.length + 1,
            bye.reason === 'LATE_ENTRY' ? 'LATE_ENTRY' : 'ABSENCE',
            bye.reason === 'LATE_ENTRY' ? 0 : undefined
          )
        )
      } else {
        lateRequestedByes.push({
          entityId: bye.entityId,
          roundNumber: bye.roundNumber
        })
      }
    }

    for (const warning of result.warnings) {
      const plan = plans.find(
        (candidate) =>
          candidate.whiteEntityId === warning.entityIds[0] ||
          candidate.blackEntityId === warning.entityIds[0]
      )
      engineWarnings.push({
        code: warning.code,
        severity: warning.severity,
        message: warning.message,
        entityIds: [...warning.entityIds],
        tableNumber: plan?.tableNumber ?? null
      })
    }

    return {
      plans: plans.sort((left, right) => left.tableNumber - right.tableNumber),
      lateRequestedByes,
      warnings: engineWarnings,
      engineVersion: result.engineVersion,
      inputHash: ''
    }
  }

  private bergerHashPayload(
    context: LoadedTournament,
    roundNumber: number
  ): unknown {
    const participants =
      context.tournament.mode === 'INDIVIDUAL'
        ? context.players
            .filter((player) => player.tpn !== null)
            .map((player) => ({ id: player.id, tpn: player.tpn as number }))
        : context.teams.map((team) => ({ id: team.id, tpn: team.tpn }))

    return {
      kind: 'ROUND_ROBIN',
      roundNumber,
      cycles: context.tournament.roundRobinCycles,
      participants: participants.sort((left, right) => left.tpn - right.tpn)
    }
  }

  private planFromBerger(
    context: LoadedTournament,
    roundNumber: number
  ): PlannedRound {
    const tournament = context.tournament
    const participants =
      tournament.mode === 'INDIVIDUAL'
        ? context.players
            .filter((player) => player.tpn !== null)
            .map((player) => ({ id: player.id, tpn: player.tpn as number }))
        : context.teams.map((team) => ({ id: team.id, tpn: team.tpn }))

    const schedule = generateBergerSchedule(
      participants,
      tournament.roundRobinCycles
    )

    if (roundNumber > schedule.rounds.length) {
      throw new AppError(
        'ROUND_OUT_OF_RANGE',
        `Round ${roundNumber} exceeds the ${schedule.rounds.length}-round Berger schedule`
      )
    }

    if (roundNumber > 1) {
      const firstRound = context.rounds.find(
        (round) => round.row.round_number === 1
      )

      if (firstRound === undefined) {
        throw new AppError(
          'PREVIOUS_ROUND_MISSING',
          'The Berger schedule cannot be reconstructed without round 1'
        )
      }

      const stored = new Set<string>()

      for (const match of firstRound.matches) {
        stored.add(match.row.white_entity_id)

        if (match.row.black_entity_id !== null) {
          stored.add(match.row.black_entity_id)
        }
      }

      const expected = new Set<string>()

      for (const pair of schedule.rounds[0]?.pairs ?? []) {
        expected.add(pair.whiteEntityId)
        expected.add(pair.blackEntityId)
      }

      if (schedule.rounds[0]?.byeEntityId) {
        expected.add(schedule.rounds[0].byeEntityId)
      }

      const differs =
        stored.size !== expected.size ||
        [...stored].some((id) => !expected.has(id))

      if (differs) {
        throw new AppError(
          'ROUND_ROBIN_LATE_ENTRY',
          'A new participant cannot be added to a round robin after round 1; reset the schedule or start a new tournament'
        )
      }
    }

    const round = schedule.rounds[roundNumber - 1]

    if (round === undefined) {
      throw new AppError('ROUND_OUT_OF_RANGE', `Round ${roundNumber} is not scheduled`)
    }

    const playersById = new Map(context.players.map((player) => [player.id, player]))
    const teamsById = new Map(context.teams.map((team) => [team.id, team]))
    const available = (entityId: string): boolean => {
      if (tournament.mode === 'INDIVIDUAL') {
        const player = playersById.get(entityId)
        return (
          player !== undefined &&
          player.isActive &&
          !player.pausedRounds.includes(roundNumber)
        )
      }

      const team = teamsById.get(entityId)
      return (
        team !== undefined &&
        !team.isWithdrawn &&
        !team.pausedRounds.includes(roundNumber)
      )
    }

    const plans: PlannedMatch[] = []

    for (const pair of round.pairs) {
      const whiteAvailable = available(pair.whiteEntityId)
      const blackAvailable = available(pair.blackEntityId)

      if (whiteAvailable && blackAvailable) {
        const plan = this.planFromPair(
          context,
          roundNumber,
          pair.tableNumber,
          pair.whiteEntityId,
          pair.blackEntityId
        )
        plans.push({ ...plan, origin: 'BERGER' })
        continue
      }

      if (whiteAvailable !== blackAvailable) {
        plans.push({
          tableNumber: pair.tableNumber,
          whiteEntityId: pair.whiteEntityId,
          blackEntityId: pair.blackEntityId,
          byeType: 'FORFEIT',
          origin: 'ABSENCE',
          isManual: false,
          games: [],
          forfeitWinnerEntityId: whiteAvailable
            ? pair.whiteEntityId
            : pair.blackEntityId
        })
        continue
      }

      const games =
        tournament.mode === 'TEAM'
          ? this.plannedGamesForTeam(
              context,
              roundNumber,
              pair.whiteEntityId,
              pair.blackEntityId
            ).map((game) => ({ ...game, result: '0F-0F' as GameResult }))
          : [
              {
                boardNumber: 1,
                whitePlayerId: pair.whiteEntityId,
                blackPlayerId: pair.blackEntityId,
                result: '0F-0F' as GameResult
              }
            ]

      plans.push({
        tableNumber: pair.tableNumber,
        whiteEntityId: pair.whiteEntityId,
        blackEntityId: pair.blackEntityId,
        byeType: 'NONE',
        origin: 'ABSENCE',
        isManual: false,
        games
      })
    }

    if (round.byeEntityId !== null) {
      plans.push({
        tableNumber: plans.length + 1,
        whiteEntityId: round.byeEntityId,
        blackEntityId: null,
        byeType: 'SCHEDULED_BYE',
        origin: 'BERGER',
        isManual: false,
        games: []
      })
    }

    return {
      plans: plans.sort((left, right) => left.tableNumber - right.tableNumber),
      lateRequestedByes: [],
      warnings: [],
      engineVersion: BERGER_ENGINE_VERSION,
      inputHash: hashCanonical(this.bergerHashPayload(context, roundNumber))
    }
  }

  private analysisWarnings(
    context: LoadedTournament,
    roundNumber: number,
    plans: readonly PlannedMatch[],
    participants: readonly PairingParticipant[]
  ): PersistentWarning[] {
    const details = analyzeRound({
      roundNumber,
      mode: context.tournament.mode,
      matches: plans.map((plan) => ({
        tableNumber: plan.tableNumber,
        whiteEntityId: plan.whiteEntityId,
        blackEntityId: plan.blackEntityId,
        byeType: plan.byeType,
        games: plan.games.map((game) => ({
          boardNumber: game.boardNumber,
          result: game.result
        }))
      })),
      participants
    })

    return details.map((warning: RoundWarningDetail) => ({
      code: warning.code,
      severity: warning.severity,
      message: warning.message,
      entityIds: [...warning.entityIds],
      tableNumber: warning.tableNumber
    }))
  }

  private writePlan(
    database: SqliteDatabase,
    tournament: TournamentRecord,
    roundId: string,
    plan: PlannedMatch,
    now: string
  ): MatchRow {
    const score = scorePlan(tournament, plan)
    const match: MatchRow = {
      id: randomUUID(),
      round_id: roundId,
      table_number: plan.tableNumber,
      white_entity_id: plan.whiteEntityId,
      black_entity_id: plan.blackEntityId,
      white_match_pts_x2: score.whiteMatchPointsX2,
      black_match_pts_x2: score.blackMatchPointsX2,
      white_board_pts_x2: score.whiteBoardPointsX2,
      black_board_pts_x2: score.blackBoardPointsX2,
      bye_type: plan.byeType,
      origin: plan.origin,
      is_manual: plan.isManual ? 1 : 0,
      created_at: now,
      updated_at: now
    }

    insertMatchRow(database, match)

    for (const game of plan.games) {
      insertGameRow(database, {
        id: randomUUID(),
        match_id: match.id,
        board_number: game.boardNumber,
        white_player_id: game.whitePlayerId,
        black_player_id: game.blackPlayerId,
        result: game.result,
        created_at: now,
        updated_at: now
      })
    }

    return match
  }

  private writeLateRequestedByes(
    database: SqliteDatabase,
    context: LoadedTournament,
    entries: readonly { entityId: string; roundNumber: number }[],
    now: string
  ): void {
    for (const entry of entries) {
      const target = context.rounds.find(
        (round) => round.row.round_number === entry.roundNumber
      )

      if (target === undefined) {
        throw new AppError(
          'PREVIOUS_ROUND_MISSING',
          `Cannot record a late-entry bye for round ${entry.roundNumber}: the round does not exist`
        )
      }

      const alreadyPresent = target.matches.some(
        (match) =>
          match.row.white_entity_id === entry.entityId ||
          match.row.black_entity_id === entry.entityId
      )

      if (alreadyPresent) {
        continue
      }

      const maxTable = target.matches.reduce(
        (max, match) => Math.max(max, match.row.table_number),
        0
      )

      this.writePlan(
        database,
        context.tournament,
        target.row.id,
        this.requestedByePlan(
          entry.entityId,
          maxTable + 1,
          'LATE_ENTRY',
          0
        ),
        now
      )
    }
  }

  private writeWarnings(
    database: SqliteDatabase,
    roundId: string,
    roundNumber: number,
    warnings: readonly PersistentWarning[],
    matches: readonly MatchRow[],
    now: string,
    source: 'ENGINE' | 'EDIT'
  ): void {
    const matchByTable = new Map(matches.map((match) => [match.table_number, match]))

    for (const warning of dedupeWarnings(warnings)) {
      const match =
        warning.tableNumber === null
          ? undefined
          : matchByTable.get(warning.tableNumber)

      insertWarningRow(database, {
        id: randomUUID(),
        round_id: roundId,
        match_id: match?.id ?? null,
        entity_id: warning.entityIds[0] ?? null,
        code: warning.code,
        severity: warning.severity,
        details_json: JSON.stringify({
          roundNumber,
          tableNumber: warning.tableNumber,
          entityIds: warning.entityIds,
          message: warning.message,
          source
        }),
        acknowledged: 0,
        created_at: now
      })
    }
  }

  private writePlannedRound(
    database: SqliteDatabase,
    context: LoadedTournament,
    roundNumber: number,
    planned: PlannedRound,
    existing: RoundRow | null,
    now: string
  ): string {
    let roundId = existing?.id ?? randomUUID()

    if (existing !== null) {
      deleteRoundContent(database, existing.id)
      updateRoundGenerated(database, existing.id, {
        status: 'DRAFT',
        engineVersion: planned.engineVersion,
        inputHash: planned.inputHash,
        pairingSeed: null,
        generatedAt: now
      })
    } else {
      insertRoundRow(database, {
        id: roundId,
        tournament_id: context.tournament.id,
        round_number: roundNumber,
        status: 'DRAFT',
        engine_version: planned.engineVersion,
        input_hash: planned.inputHash,
        pairing_seed: null,
        generated_at: now,
        published_at: null,
        completed_at: null
      })
    }

    const matches: MatchRow[] = []

    for (const plan of planned.plans) {
      matches.push(
        this.writePlan(database, context.tournament, roundId, plan, now)
      )
    }

    this.writeLateRequestedByes(database, context, planned.lateRequestedByes, now)
    this.writeWarnings(
      database,
      roundId,
      roundNumber,
      planned.warnings,
      matches,
      now,
      'ENGINE'
    )

    return roundId
  }

  private async loadContext(): Promise<LoadedTournament> {
    return this.session.read((database) => loadTournamentData(database))
  }

  async getState(request: RoundStateRequest = {}): Promise<RoundManagerState> {
    const context = await this.loadContext()
    const tournament = context.tournament
    const suggestedRoundNumber = this.suggestedRoundNumber(context)
    const focusRoundNumber =
      request.roundNumber ?? suggestedRoundNumber
    const detailRound = context.rounds.find(
      (round) => round.row.round_number === focusRoundNumber
    )
    const detail =
      detailRound === undefined
        ? null
        : this.roundDetail(context, detailRound)

    const cacheWarnings: string[] = []

    for (const round of context.rounds) {
      for (const match of round.matches) {
        const computed = scoreMatch(toMatchScoreInput(tournament, match))
        const row = match.row

        if (
          computed.whiteMatchPointsX2 !== row.white_match_pts_x2 ||
          computed.blackMatchPointsX2 !== row.black_match_pts_x2 ||
          computed.whiteBoardPointsX2 !== row.white_board_pts_x2 ||
          computed.blackBoardPointsX2 !== row.black_board_pts_x2
        ) {
          cacheWarnings.push(
            `Round ${round.row.round_number}, table ${row.table_number}: cached score differs from source data`
          )
        }
      }
    }

    return {
      tournamentId: tournament.id,
      revision: tournament.revision,
      tournamentStatus: tournament.status,
      mode: tournament.mode,
      pairingSystem: tournament.pairingSystem,
      boardsPerTeam: tournament.boardsPerTeam,
      enforceBoardOrder: tournament.enforceBoardOrder,
      totalRounds: this.maxRoundNumber(context),
      suggestedRoundNumber,
      rounds: context.rounds.map((round) => this.roundOverview(context, round)),
      detail,
      standings: this.standingsView(context),
      participants: this.participantViews(context),
      cacheWarnings
    }
  }

  /**
   * Read-only projector projection. Partial requests rebuild only the
   * requested scopes so a projector event handler can avoid reloading data
   * that did not change. The underlying read is still one serialised snapshot.
   */
  async getProjectorReadModel(
    selection: { readonly roundNumber: number | null; readonly filter: PrintFilter },
    scopes?: readonly ProjectorScope[]
  ): Promise<{
    readonly tournamentId: string
    readonly revision: number
    readonly tournament?: ProjectorTournamentView
    readonly rounds?: readonly ProjectorRoundOverview[]
    readonly pairings?: ProjectorPairingsView | null
    readonly standings?: ProjectorStandingsView | null
  }> {
    const context = await this.loadContext()
    const tournament = context.tournament
    const wants = (scope: ProjectorScope): boolean =>
      scopes === undefined || scopes.includes(scope)
    const sortedRounds = [...context.rounds].sort(
      (left, right) => left.row.round_number - right.row.round_number
    )
    const selectedRound =
      selection.roundNumber === null
        ? sortedRounds[sortedRounds.length - 1] ?? null
        : sortedRounds.find(
            (round) => round.row.round_number === selection.roundNumber
          ) ?? sortedRounds[sortedRounds.length - 1] ?? null
    const result: {
      tournamentId: string
      revision: number
      tournament?: ProjectorTournamentView
      rounds?: readonly ProjectorRoundOverview[]
      pairings?: ProjectorPairingsView | null
      standings?: ProjectorStandingsView | null
    } = {
      tournamentId: tournament.id,
      revision: tournament.revision
    }

    if (wants('TOURNAMENT')) {
      result.tournament = {
        id: tournament.id,
        name: tournament.name,
        mode: tournament.mode,
        pairingSystem: tournament.pairingSystem,
        status: tournament.status,
        revision: tournament.revision,
        boardsPerTeam: tournament.boardsPerTeam,
        totalRounds: this.maxRoundNumber(context),
        tieBreaks: tournament.tieBreaks,
        categoryReferenceYear: tournament.categoryReferenceYear,
        updatedAt: tournament.updatedAt
      }
      result.rounds = sortedRounds.map((round) => ({
        roundNumber: round.row.round_number,
        status: roundStatus(round.row),
        matchCount: round.matches.length,
        pendingCount: this.pendingCount(round)
      }))
    }

    if (wants('PAIRINGS')) {
      result.pairings =
        selectedRound === null
          ? null
          : {
              roundNumber: selectedRound.row.round_number,
              status: roundStatus(selectedRound.row),
              generatedAt: selectedRound.row.generated_at,
              publishedAt: selectedRound.row.published_at,
              completedAt: selectedRound.row.completed_at,
              pendingCount: this.pendingCount(selectedRound),
              matches: selectedRound.matches.map((match) =>
                this.matchView(context, selectedRound, match)
              )
            }
    }

    if (wants('STANDINGS')) {
      result.standings = this.projectorStandingsView(
        context,
        selectedRound?.row.round_number ?? null,
        selection.filter
      )
    }

    return result
  }

  private projectorStandingsView(
    context: LoadedTournament,
    throughRoundLimit: number | null,
    requestedFilter: PrintFilter
  ): ProjectorStandingsView {
    const tournament = context.tournament
    const filter = normalizePrintFilter(requestedFilter)
    const referenceYear = tournament.categoryReferenceYear
    const filterLabel = describePrintFilter(filter, referenceYear)
    const allRounds = toStandingsRounds(context.rounds, tournament.mode)
    const rounds =
      throughRoundLimit === null
        ? allRounds
        : allRounds.filter((round) => round.roundNumber <= throughRoundLimit)
    const participants =
      tournament.mode === 'INDIVIDUAL'
        ? context.players
            .filter((player) => player.tpn !== null)
            .map((player) => ({
              id: player.id,
              tpn: player.tpn as number,
              displayName: nameOf(player)
            }))
        : context.teams.map((team) => ({
            id: team.id,
            tpn: team.tpn,
            displayName: team.name
          }))
    const outcome = calculateStandings(
      {
        participants,
        rounds,
        config: toStandingsConfig(tournament)
      },
      throughRoundLimit ?? undefined
    )

    if (!outcome.ok) {
      return {
        throughRound: null,
        filter,
        filterLabel,
        totalParticipants: 0,
        rows: [],
        warnings: [{ code: outcome.error.code, message: outcome.error.message }]
      }
    }

    const playersById = new Map(
      context.players.map((player) => [player.id, player])
    )
    const teamsById = new Map(context.teams.map((team) => [team.id, team]))
    const rows: ProjectorStandingRowView[] = []
    let filterPosition = 0

    for (const row of outcome.result.rows) {
      const player = playersById.get(row.entityId)
      const team = teamsById.get(row.entityId)
      const subject =
        tournament.mode === 'INDIVIDUAL'
          ? {
              gender: player?.gender ?? null,
              birthYear: player?.birthYear ?? null,
              elo:
                player === undefined
                  ? null
                  : player.eloFide > 0
                    ? player.eloFide
                    : player.eloFsi > 0
                      ? player.eloFsi
                      : null
            }
          : {
              gender: null,
              birthYear: null,
              elo:
                team !== undefined && team.averageElo > 0
                  ? team.averageElo
                  : null
            }

      if (!matchesPrintFilter(subject, filter, referenceYear)) {
        continue
      }

      filterPosition += 1
      rows.push({
        entityId: row.entityId,
        tpn: row.tpn,
        displayName: row.displayName,
        rank: row.rank,
        position: row.position,
        exAequo: row.exAequo,
        scoreX2: row.scoreX2,
        gamePointsX2: row.gamePointsX2,
        matchPointsX2: row.matchPointsX2,
        wins: row.overTheBoardWins,
        draws: row.overTheBoardDraws,
        losses: row.overTheBoardLosses,
        encounters: row.encounters.length,
        filterPosition: filter.kind === 'ALL' ? null : filterPosition,
        tieBreaks: row.tieBreaks.map((tieBreak) => ({
          code: tieBreak.code,
          value: tieBreak.value,
          scale: tieBreak.scale,
          applicable: tieBreak.applicable
        }))
      })
    }

    return {
      throughRound: outcome.result.lastIncludedRound,
      filter,
      filterLabel,
      totalParticipants: outcome.result.rows.length,
      rows,
      warnings: outcome.result.warnings.map((warning) => ({
        code: warning.code,
        message: warning.message
      }))
    }
  }

  private maxRoundNumber(context: LoadedTournament): number {
    if (context.tournament.pairingSystem !== 'ROUND_ROBIN') {
      return context.tournament.totalRounds
    }

    const participants =
      context.tournament.mode === 'INDIVIDUAL'
        ? context.players
            .filter((player) => player.tpn !== null)
            .map((player) => ({ id: player.id, tpn: player.tpn as number }))
        : context.teams.map((team) => ({ id: team.id, tpn: team.tpn }))

    try {
      return generateBergerSchedule(
        participants,
        context.tournament.roundRobinCycles
      ).rounds.length
    } catch {
      return context.tournament.totalRounds
    }
  }

  private suggestedRoundNumber(context: LoadedTournament): number {
    const incomplete = context.rounds.find(
      (round) => round.row.status !== 'COMPLETED'
    )

    if (incomplete !== undefined) {
      return incomplete.row.round_number
    }

    const last = context.rounds.reduce(
      (max, round) => Math.max(max, round.row.round_number),
      0
    )
    const candidate = last + 1
    const maximum = Math.max(1, this.maxRoundNumber(context))

    return Math.min(Math.max(candidate, 1), maximum)
  }

  private canonicalHashFor(
    context: LoadedTournament,
    roundNumber: number
  ): string | null {
    if (context.tournament.pairingSystem === 'ROUND_ROBIN') {
      return hashCanonical(this.bergerHashPayload(context, roundNumber))
    }

    const history = this.historyFor(context, roundNumber)

    return history.ok ? hashCanonical(history.pairingInput) : null
  }

  private staleFor(context: LoadedTournament, round: LoadedRound): boolean {
    const stored = round.row.input_hash

    if (stored === null || round.row.round_number < 2) {
      return false
    }

    const canonical = this.canonicalHashFor(context, round.row.round_number)

    return canonical !== null && canonical !== stored
  }

  private pendingCount(round: LoadedRound): number {
    let pending = 0

    for (const match of round.matches) {
      if (match.row.bye_type !== 'NONE') {
        continue
      }

      if (match.games.length === 0) {
        pending += 1
        continue
      }

      pending += match.games.filter((game) => game.result === 'PENDING').length
    }

    return pending
  }

  private roundOverview(
    context: LoadedTournament,
    round: LoadedRound
  ): RoundOverview {
    return {
      roundNumber: round.row.round_number,
      status: roundStatus(round.row),
      matchCount: round.matches.length,
      pendingCount: this.pendingCount(round),
      stale: this.staleFor(context, round),
      generatedAt: round.row.generated_at,
      publishedAt: round.row.published_at,
      completedAt: round.row.completed_at
    }
  }

  private warningViews(
    round: LoadedRound,
    matchId?: string
  ): RoundWarningView[] {
    const tableByMatch = new Map(
      round.matches.map((match) => [match.row.id, match.row.table_number])
    )

    return round.warnings
      .filter((warning) => matchId === undefined || warning.match_id === matchId)
      .map((warning) => {
        let details: Record<string, unknown> = {}

        try {
          details = JSON.parse(warning.details_json) as Record<string, unknown>
        } catch {
          details = {}
        }

        const entityIds = Array.isArray(details.entityIds)
          ? details.entityIds.filter(
              (entry): entry is string => typeof entry === 'string'
            )
          : []

        return {
          id: warning.id,
          code: warning.code,
          severity: warning.severity === 'INFO' ? 'INFO' : 'WARNING',
          message:
            typeof details.message === 'string' ? details.message : warning.code,
          entityIds,
          tableNumber:
            warning.match_id === null
              ? null
              : tableByMatch.get(warning.match_id) ?? null,
          acknowledged: warning.acknowledged === 1
        }
      })
  }

  private matchView(
    context: LoadedTournament,
    round: LoadedRound,
    match: LoadedMatch
  ): RoundMatchView {
    const playersById = new Map(
      context.players.map((player) => [player.id, player])
    )
    const teamsById = new Map(context.teams.map((team) => [team.id, team]))
    const nameFor = (entityId: string | null): string | null => {
      if (entityId === null) {
        return null
      }

      if (context.tournament.mode === 'TEAM') {
        return teamsById.get(entityId)?.name ?? entityId
      }

      return nameOf(playersById.get(entityId))
    }
    const games: RoundGameView[] = match.games.map((game) => ({
      boardNumber: game.board_number,
      whitePlayerId: game.white_player_id,
      blackPlayerId: game.black_player_id,
      whiteName:
        game.white_player_id === null
          ? null
          : nameOf(playersById.get(game.white_player_id)),
      blackName:
        game.black_player_id === null
          ? null
          : nameOf(playersById.get(game.black_player_id)),
      result: gameResult(game)
    }))
    const result =
      context.tournament.mode === 'INDIVIDUAL' && match.games.length > 0
        ? gameResult(match.games[0])
        : null

    return {
      id: match.row.id,
      tableNumber: match.row.table_number,
      whiteEntityId: match.row.white_entity_id,
      blackEntityId: match.row.black_entity_id,
      whiteName: nameFor(match.row.white_entity_id) ?? match.row.white_entity_id,
      blackName: nameFor(match.row.black_entity_id),
      byeType: matchByeType(match.row),
      origin: matchOrigin(match.row),
      isManual: match.row.is_manual === 1,
      whiteMatchPointsX2: match.row.white_match_pts_x2,
      blackMatchPointsX2: match.row.black_match_pts_x2,
      whiteBoardPointsX2: match.row.white_board_pts_x2,
      blackBoardPointsX2: match.row.black_board_pts_x2,
      result,
      games,
      warnings: this.warningViews(round, match.row.id)
    }
  }

  private roundDetail(
    context: LoadedTournament,
    round: LoadedRound
  ): RoundDetailView {
    return {
      roundNumber: round.row.round_number,
      status: roundStatus(round.row),
      engineVersion: round.row.engine_version,
      inputHash: round.row.input_hash,
      stale: this.staleFor(context, round),
      generatedAt: round.row.generated_at,
      publishedAt: round.row.published_at,
      completedAt: round.row.completed_at,
      pendingCount: this.pendingCount(round),
      matches: round.matches.map((match) => this.matchView(context, round, match)),
      warnings: this.warningViews(round)
    }
  }

  private standingsView(context: LoadedTournament): RoundStandingsView | null {
    const tournament = context.tournament
    const participants =
      tournament.mode === 'INDIVIDUAL'
        ? context.players
            .filter((player) => player.tpn !== null)
            .map((player) => ({
              id: player.id,
              tpn: player.tpn as number,
              displayName: nameOf(player)
            }))
        : context.teams.map((team) => ({
            id: team.id,
            tpn: team.tpn,
            displayName: team.name
          }))
    const rounds = toStandingsRounds(context.rounds, tournament.mode)
    const throughRound =
      rounds.length === 0
        ? null
        : rounds.reduce(
            (max, round) => Math.max(max, round.roundNumber),
            0
          )
    const outcome = calculateStandings(
      {
        participants,
        rounds,
        config: toStandingsConfig(tournament)
      },
      throughRound
    )

    if (!outcome.ok) {
      return {
        throughRound,
        rows: [],
        warnings: [{ code: outcome.error.code, message: outcome.error.message }]
      }
    }

    const rows: StandingRowView[] = outcome.result.rows.map((row) => ({
      entityId: row.entityId,
      tpn: row.tpn,
      displayName: row.displayName,
      rank: row.rank,
      position: row.position,
      exAequo: row.exAequo,
      scoreX2: row.scoreX2,
      gamePointsX2: row.gamePointsX2,
      matchPointsX2: row.matchPointsX2,
      wins: row.overTheBoardWins,
      draws: row.overTheBoardDraws,
      losses: row.overTheBoardLosses,
      encounters: row.encounters.length,
      tieBreaks: row.tieBreaks.map((tieBreak) => ({
        code: tieBreak.code,
        value: tieBreak.value,
        scale: tieBreak.scale,
        applicable: tieBreak.applicable
      }))
    }))

    return {
      throughRound: outcome.result.lastIncludedRound,
      rows,
      warnings: outcome.result.warnings.map((warning) => ({
        code: warning.code,
        message: warning.message
      }))
    }
  }

  private participantViews(context: LoadedTournament): RoundParticipantView[] {
    const standings = this.standingsView(context)
    const scores = new Map(
      (standings?.rows ?? []).map((row) => [row.entityId, row.scoreX2])
    )
    const generatedRounds = context.rounds
      .filter((round) => round.row.status !== 'DRAFT')
      .map((round) => ({ generated_at: round.row.generated_at }))

    if (context.tournament.mode === 'INDIVIDUAL') {
      return context.players.map((player) => ({
        id: player.id,
        displayName: nameOf(player),
        tpn: player.tpn,
        rosterOrder: player.rosterOrder,
        teamId: player.teamId,
        isActive: player.isActive,
        isWithdrawn: false,
        pausedRounds: player.pausedRounds,
        entryRound: entryRoundFor(player.createdAt, generatedRounds),
        scoreX2: scores.get(player.id) ?? 0
      }))
    }

    return context.teams.map((team) => ({
      id: team.id,
      displayName: team.name,
      tpn: team.tpn,
      rosterOrder: null,
      teamId: null,
      isActive: true,
      isWithdrawn: team.isWithdrawn,
      pausedRounds: team.pausedRounds,
      entryRound: entryRoundFor(team.createdAt, generatedRounds),
      scoreX2: scores.get(team.id) ?? 0
    }))
  }

  async generate(input: GenerateRoundInput): Promise<MutationResult> {
    const context = await this.loadContext()
    const tournament = context.tournament
    ensureActive(tournament)

    if (!Number.isInteger(input.roundNumber) || input.roundNumber < 1) {
      throw new AppError('INVALID_ROUND', 'roundNumber must be a positive integer')
    }

    if (
      tournament.pairingSystem === 'SWISS' &&
      input.roundNumber > tournament.totalRounds
    ) {
      throw new AppError(
        'ROUND_OUT_OF_RANGE',
        `Round ${input.roundNumber} exceeds the configured ${tournament.totalRounds} rounds`
      )
    }

    const existing = context.rounds.find(
      (round) => round.row.round_number === input.roundNumber
    )

    if (existing !== undefined) {
      if (input.regenerate !== true) {
        throw new AppError('ROUND_EXISTS', `Round ${input.roundNumber} already exists`)
      }

      if (
        existing.row.status !== 'DRAFT' &&
        input.confirmDestructive !== true
      ) {
        throw new AppError(
          'DESTRUCTIVE_CONFIRMATION_REQUIRED',
          'Regenerating a published round destroys recorded results and requires explicit confirmation'
        )
      }
    }

    const pendingWarning: PersistentWarning[] = []

    if (input.roundNumber > 1) {
      const previous = context.rounds.find(
        (round) => round.row.round_number === input.roundNumber - 1
      )

      if (previous === undefined) {
        throw new AppError(
          'PREVIOUS_ROUND_MISSING',
          `Generate round ${input.roundNumber - 1} before round ${input.roundNumber}`
        )
      }

      if (previous.row.status === 'DRAFT') {
        throw new AppError(
          'PREVIOUS_ROUND_DRAFT',
          'Publish the previous round before generating the next one'
        )
      }

      if (previous.row.status === 'PUBLISHED') {
        if (input.confirmPendingPrevious !== true) {
          throw new AppError(
            'PREVIOUS_ROUND_NOT_COMPLETED',
            'The previous round is not COMPLETED; confirm to generate the next round with incomplete results',
            { pendingMatches: this.pendingCount(previous) }
          )
        }

        pendingWarning.push({
          code: 'PREVIOUS_ROUND_NOT_COMPLETED',
          severity: 'WARNING',
          message: 'The previous round was not COMPLETED when this pairing was generated',
          entityIds: [],
          tableNumber: null
        })
      }
    }

    let planned: PlannedRound

    if (tournament.pairingSystem === 'SWISS') {
      const history = this.historyFor(context, input.roundNumber)

      if (!history.ok) {
        throw new AppError(
          'PAIRING_HISTORY_INVALID',
          history.error.message,
          history.error.details
        )
      }

      const inputHash = hashCanonical(history.pairingInput)

      await this.session.snapshot('ROUND_GENERATION', input.roundNumber)
      const revision = context.tournament.revision
      const outcome = await this.runner.run(history.pairingInput)

      if (!outcome.ok) {
        throw new AppError('PAIRING_FAILED', outcome.error.message, {
          code: outcome.error.code,
          participantIds: outcome.error.participantIds,
          details: outcome.error.details
        })
      }

      planned = this.buildSwissPlan(context, input.roundNumber, outcome.result)

      if (planned.plans.length === 0) {
        throw new AppError(
          'NO_ACTIVE_PARTICIPANTS',
          'No active participant is available for this round'
        )
      }

      planned = {
        ...planned,
        inputHash,
        warnings: dedupeWarnings([
          ...pendingWarning,
          ...planned.warnings,
          ...this.analysisWarnings(
            context,
            input.roundNumber,
            planned.plans,
            history.pairingInput.participants
          )
        ])
      }

      const mutation = await this.session.mutateGuarded(
        revision,
        input.regenerate === true ? 'ROUND_REGENERATED' : 'ROUND_GENERATED',
        'ROUND',
        null,
        { roundNumber: input.roundNumber, inputHash },
        ({ database, now }) =>
          this.writePlannedRound(
            database,
            context,
            input.roundNumber,
            planned,
            existing?.row ?? null,
            now
          )
      )

      this.emit(
        mutation.tournamentId,
        mutation.revision,
        input.regenerate === true ? 'ROUND_REGENERATED' : 'ROUND_GENERATED',
        input.roundNumber
      )
      return { revision: mutation.revision, tournamentId: mutation.tournamentId }
    }

    const berger = this.planFromBerger(context, input.roundNumber)
    await this.session.snapshot('ROUND_GENERATION', input.roundNumber)
    const revision = context.tournament.revision
    const history = this.historyFor(context, input.roundNumber)
    const analysis = history.ok
      ? this.analysisWarnings(
          context,
          input.roundNumber,
          berger.plans,
          history.pairingInput.participants
        )
      : []
    const plannedBerger: PlannedRound = {
      ...berger,
      warnings: dedupeWarnings([...pendingWarning, ...analysis])
    }

    const mutation = await this.session.mutateGuarded(
      revision,
      input.regenerate === true ? 'ROUND_REGENERATED' : 'ROUND_GENERATED',
      'ROUND',
      null,
      { roundNumber: input.roundNumber, inputHash: berger.inputHash },
      ({ database, now }) =>
        this.writePlannedRound(
          database,
          context,
          input.roundNumber,
          plannedBerger,
          existing?.row ?? null,
          now
        )
    )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      input.regenerate === true ? 'ROUND_REGENERATED' : 'ROUND_GENERATED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async savePairings(input: SaveDraftPairingsInput): Promise<MutationResult> {
    const context = await this.loadContext()
    ensureActive(context.tournament)
    const round = roundStatusOrThrow(
      context.rounds.find(
        (candidate) => candidate.row.round_number === input.roundNumber
      )?.row ?? null,
      input.roundNumber
    )

    if (round.status !== 'DRAFT') {
      throw new AppError(
        'ROUND_NOT_EDITABLE',
        'Only a DRAFT round can be re-paired manually'
      )
    }

    const loadedRound = context.rounds.find(
      (candidate) => candidate.row.id === round.id
    ) as LoadedRound
    const pairings = normalizeDraftPairings(input.pairings)
    const participants = this.historyParticipants(context, input.roundNumber).filter(
      (participant) => participant.entryRound <= input.roundNumber
    )
    const validation = validateDraftPairings({
      roundNumber: input.roundNumber,
      pairingSystem: context.tournament.pairingSystem,
      pairings,
      participants: participants.map((participant) => ({
        id: participant.id,
        isActive: participant.isActive,
        isWithdrawn: participant.isWithdrawn,
        pausedRounds: participant.pausedRounds
      }))
    })

    if (!validation.ok) {
      throw new AppError(validation.code, validation.message, {
        entityIds: validation.entityIds
      })
    }

    const existingByTeam = new Map<string, (string | null)[]>()
    const existingByTable = new Map(
      loadedRound.matches.map((match) => [match.row.table_number, match])
    )

    for (const match of loadedRound.matches) {
      if (match.row.bye_type !== 'NONE' || match.row.black_entity_id === null) {
        continue
      }

      const lineups = lineupsFromMatch(match, context.tournament.boardsPerTeam)
      existingByTeam.set(match.row.white_entity_id, lineups.home)
      existingByTeam.set(match.row.black_entity_id, lineups.away)
    }

    const availableByTeam = new Map<string, Set<string>>()

    for (const team of context.teams) {
      availableByTeam.set(
        team.id,
        new Set(
          context.players
            .filter(
              (player) =>
                player.teamId === team.id &&
                player.rosterOrder !== null &&
                player.isActive &&
                !player.pausedRounds.includes(input.roundNumber)
            )
            .map((player) => player.id)
        )
      )
    }

    const reuseLineup = (
      teamId: string,
      candidate: readonly (string | null)[]
    ): (string | null)[] | undefined => {
      const available = availableByTeam.get(teamId)

      if (available === undefined || candidate.length !== context.tournament.boardsPerTeam) {
        return undefined
      }

      const valid = candidate.every(
        (id) => id === null || available.has(id)
      )

      return valid ? [...candidate] : undefined
    }

    const plans: PlannedMatch[] = pairings.map((pairing) => {
      const previous = existingByTable.get(pairing.tableNumber)

      if (pairing.byeType !== 'NONE') {
        return {
          tableNumber: pairing.tableNumber,
          whiteEntityId: pairing.whiteEntityId,
          blackEntityId: null,
          byeType: pairing.byeType,
          origin: 'MANUAL',
          isManual: true,
          games: []
        }
      }

      const blackEntityId = pairing.blackEntityId as string

      if (context.tournament.mode === 'INDIVIDUAL') {
        return {
          tableNumber: pairing.tableNumber,
          whiteEntityId: pairing.whiteEntityId,
          blackEntityId,
          byeType: 'NONE',
          origin: 'MANUAL',
          isManual: true,
          games: [
            {
              boardNumber: 1,
              whitePlayerId: pairing.whiteEntityId,
              blackPlayerId: blackEntityId,
              result: 'PENDING'
            }
          ]
        }
      }

      const homeCandidate =
        previous !== undefined && previous.row.white_entity_id === pairing.whiteEntityId
          ? lineupsFromMatch(previous, context.tournament.boardsPerTeam).home
          : existingByTeam.get(pairing.whiteEntityId)
      const awayCandidate =
        previous !== undefined && previous.row.black_entity_id === blackEntityId
          ? lineupsFromMatch(previous, context.tournament.boardsPerTeam).away
          : existingByTeam.get(blackEntityId)
      const home =
        homeCandidate === undefined
          ? undefined
          : reuseLineup(pairing.whiteEntityId, homeCandidate)
      const away =
        awayCandidate === undefined
          ? undefined
          : reuseLineup(blackEntityId, awayCandidate)

      return {
        tableNumber: pairing.tableNumber,
        whiteEntityId: pairing.whiteEntityId,
        blackEntityId,
        byeType: 'NONE',
        origin: 'MANUAL',
        isManual: true,
        games: this.plannedGamesForTeam(
          context,
          input.roundNumber,
          pairing.whiteEntityId,
          blackEntityId,
          home,
          away
        )
      }
    })

    const history = this.historyFor(context, input.roundNumber)
    const analysisParticipantsForDraft = history.ok
      ? history.pairingInput.participants
      : []
    const warnings = this.analysisWarnings(
      context,
      input.roundNumber,
      plans,
      analysisParticipantsForDraft
    )

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'ROUND_PAIRINGS_UPDATED',
      'ROUND',
      round.id,
      { roundNumber: input.roundNumber, pairings },
      ({ database, now }) => {
        deleteRoundContent(database, round.id)
        const matches = plans.map((plan) =>
          this.writePlan(database, context.tournament, round.id, plan, now)
        )
        this.writeWarnings(
          database,
          round.id,
          input.roundNumber,
          warnings,
          matches,
          now,
          'EDIT'
        )
      }
    )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      'ROUND_PAIRINGS_UPDATED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async invertMatch(input: InvertMatchInput): Promise<MutationResult> {
    const context = await this.loadContext()
    ensureActive(context.tournament)
    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === input.roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${input.roundNumber} does not exist`)
    }

    if (round.row.status !== 'DRAFT') {
      throw new AppError(
        'ROUND_NOT_EDITABLE',
        'Colours can be inverted only while the round is a DRAFT'
      )
    }

    const match = round.matches.find(
      (candidate) => candidate.row.table_number === input.tableNumber
    )

    if (match === undefined) {
      throw new AppError('MATCH_NOT_FOUND', `Table ${input.tableNumber} does not exist`)
    }

    if (match.row.black_entity_id === null || match.row.bye_type !== 'NONE') {
      throw new AppError('INVALID_MATCH', 'A bye cannot be inverted')
    }

    const white = match.row.black_entity_id
    const black = match.row.white_entity_id
    let games: PlannedGame[]

    if (context.tournament.mode === 'INDIVIDUAL') {
      games = [
        {
          boardNumber: 1,
          whitePlayerId: white,
          blackPlayerId: black,
          result: 'PENDING'
        }
      ]
    } else {
      const lineups = lineupsFromMatch(match, context.tournament.boardsPerTeam)
      games = this.plannedGamesForTeam(
        context,
        input.roundNumber,
        white,
        black,
        lineups.away,
        lineups.home
      )
    }

    const score = scorePlan(context.tournament, {
      tableNumber: input.tableNumber,
      whiteEntityId: white,
      blackEntityId: black,
      byeType: 'NONE',
      origin: 'MANUAL',
      isManual: true,
      games
    })
    const invertedPlan: PlannedMatch = {
      tableNumber: input.tableNumber,
      whiteEntityId: white,
      blackEntityId: black,
      byeType: 'NONE',
      origin: 'MANUAL',
      isManual: true,
      games
    }
    const plansAfter = round.matches.map((candidate) =>
      candidate.row.id === match.row.id ? invertedPlan : planFromLoaded(candidate)
    )
    const history = this.historyFor(context, input.roundNumber)
    const warnings = history.ok
      ? this.analysisWarnings(
          context,
          input.roundNumber,
          plansAfter,
          history.pairingInput.participants
        )
      : []

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'ROUND_COLORS_INVERTED',
      'ROUND',
      round.row.id,
      { roundNumber: input.roundNumber, tableNumber: input.tableNumber },
      ({ database, now }) => {
        updateMatchShape(database, match.row.id, {
          whiteEntityId: white,
          blackEntityId: black,
          byeType: 'NONE',
          origin: 'MANUAL',
          isManual: true,
          updatedAt: now
        })
        deleteGamesForMatch(database, match.row.id)

        for (const game of games) {
          insertGameRow(database, {
            id: randomUUID(),
            match_id: match.row.id,
            board_number: game.boardNumber,
            white_player_id: game.whitePlayerId,
            black_player_id: game.blackPlayerId,
            result: game.result,
            created_at: now,
            updated_at: now
          })
        }

        updateMatchTotals(database, match.row.id, {
          whiteMatchPointsX2: score.whiteMatchPointsX2,
          blackMatchPointsX2: score.blackMatchPointsX2,
          whiteBoardPointsX2: score.whiteBoardPointsX2,
          blackBoardPointsX2: score.blackBoardPointsX2,
          updatedAt: now
        })
        deleteRoundWarnings(database, round.row.id)
        this.writeWarnings(
          database,
          round.row.id,
          input.roundNumber,
          warnings,
          round.matches.map((candidate) => candidate.row),
          now,
          'EDIT'
        )
      }
    )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      'ROUND_COLORS_INVERTED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async publish(roundNumber: number): Promise<MutationResult> {
    const context = await this.loadContext()
    ensureActive(context.tournament)
    const round = roundStatusOrThrow(
      context.rounds.find(
        (candidate) => candidate.row.round_number === roundNumber
      )?.row ?? null,
      roundNumber
    )

    if (round.status !== 'DRAFT') {
      throw new AppError('ROUND_NOT_DRAFT', 'Only a DRAFT round can be published')
    }

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'ROUND_PUBLISHED',
      'ROUND',
      round.id,
      { roundNumber },
      ({ database, now }) => {
        updateRoundStatus(database, round.id, 'PUBLISHED', 'published_at', now)
      }
    )

    this.emit(mutation.tournamentId, mutation.revision, 'ROUND_PUBLISHED', roundNumber)
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async complete(roundNumber: number): Promise<MutationResult> {
    const context = await this.loadContext()
    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${roundNumber} does not exist`)
    }

    if (round.row.status !== 'PUBLISHED') {
      throw new AppError(
        'ROUND_NOT_PUBLISHED',
        'Only a published round can be completed'
      )
    }

    const pending = round.matches
      .filter((match) => matchHasPending(match))
      .map((match) => match.row.table_number)

    if (pending.length > 0) {
      throw new AppError(
        'ROUND_HAS_PENDING_RESULTS',
        'Every match must be decided before the round can be completed',
        { tables: pending }
      )
    }

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'ROUND_COMPLETED',
      'ROUND',
      round.row.id,
      { roundNumber },
      ({ database, now }) => {
        updateRoundStatus(database, round.row.id, 'COMPLETED', 'completed_at', now)
      }
    )

    this.emit(mutation.tournamentId, mutation.revision, 'ROUND_COMPLETED', roundNumber)
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async reopen(roundNumber: number): Promise<MutationResult> {
    const context = await this.loadContext()
    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${roundNumber} does not exist`)
    }

    if (round.row.status !== 'COMPLETED') {
      throw new AppError(
        'ROUND_NOT_COMPLETED',
        'Only a completed round can be reopened'
      )
    }

    const mutation = await this.session.snapshotAndMutate({
      reason: 'RETROACTIVE_CORRECTION',
      roundNumber,
      expectedRevision: context.tournament.revision,
      action: 'ROUND_REOPENED',
      entityType: 'ROUND',
      entityId: round.row.id,
      payload: { roundNumber },
      task: ({ database }) => {
        updateRoundStatus(database, round.row.id, 'PUBLISHED', 'completed_at', null)

        if (context.tournament.status === 'COMPLETED') {
          updateTournamentStatus(database, 'ACTIVE')
        }
      }
    })

    this.emit(mutation.tournamentId, mutation.revision, 'ROUND_REOPENED', roundNumber)
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  private async roundMutationContext(
    roundNumber: number
  ): Promise<{
    context: LoadedTournament
    round: LoadedRound
    retroactive: boolean
  }> {
    const context = await this.loadContext()
    ensureActive(context.tournament)
    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${roundNumber} does not exist`)
    }

    if (round.row.status === 'DRAFT') {
      throw new AppError(
        'ROUND_NOT_PUBLISHED',
        'Results can be entered only after the round is published'
      )
    }

    if (round.row.status === 'COMPLETED') {
      throw new AppError(
        'ROUND_COMPLETED',
        'Reopen the completed round before changing a result'
      )
    }

    const retroactive = context.rounds.some(
      (candidate) => candidate.row.round_number > roundNumber
    )

    return { context, round, retroactive }
  }

  private recomputeMatch(
    database: SqliteDatabase,
    tournament: TournamentRecord,
    match: LoadedMatch,
    now: string
  ): void {
    const score = scoreMatch(toMatchScoreInput(tournament, match))
    updateMatchTotals(database, match.row.id, {
      whiteMatchPointsX2: score.whiteMatchPointsX2,
      blackMatchPointsX2: score.blackMatchPointsX2,
      whiteBoardPointsX2: score.whiteBoardPointsX2,
      blackBoardPointsX2: score.blackBoardPointsX2,
      updatedAt: now
    })

    const refreshed = listMatchRows(database, match.row.round_id).find(
      (row) => row.id === match.row.id
    )

    if (
      refreshed === undefined ||
      refreshed.white_match_pts_x2 !== score.whiteMatchPointsX2 ||
      refreshed.black_match_pts_x2 !== score.blackMatchPointsX2 ||
      refreshed.white_board_pts_x2 !== score.whiteBoardPointsX2 ||
      refreshed.black_board_pts_x2 !== score.blackBoardPointsX2
    ) {
      throw new AppError(
        'SCORE_CACHE_MISMATCH',
        'Cached match points diverged from the source results'
      )
    }
  }

  async enterResult(input: RoundResultInput): Promise<MutationResult> {
    const { context, round, retroactive } = await this.roundMutationContext(
      input.roundNumber
    )

    if (context.tournament.mode !== 'INDIVIDUAL') {
      throw new AppError(
        'INVALID_MODE',
        'Team matches require a result for every board'
      )
    }

    const match = round.matches.find(
      (candidate) => candidate.row.table_number === input.tableNumber
    )

    if (match === undefined) {
      throw new AppError('MATCH_NOT_FOUND', `Table ${input.tableNumber} does not exist`)
    }

    if (match.row.bye_type !== 'NONE' || match.games.length === 0) {
      throw new AppError('INVALID_MATCH', 'A bye or forfeit has no board result')
    }

    if (input.result === 'BYE') {
      throw new AppError('INVALID_RESULT', 'BYE is not a board result')
    }

    const game = match.games[0] as GameRow
    const mutation = retroactive
      ? await this.session.snapshotAndMutate({
          reason: 'RETROACTIVE_CORRECTION',
          roundNumber: input.roundNumber,
          expectedRevision: context.tournament.revision,
          action: 'ROUND_RESULT_CORRECTED',
          entityType: 'MATCH',
          entityId: match.row.id,
          payload: {
            roundNumber: input.roundNumber,
            tableNumber: input.tableNumber,
            result: input.result
          },
          task: ({ database, now }) => {
            updateGameResult(database, game.id, input.result, now)
            this.recomputeMatch(
              database,
              context.tournament,
              {
                row: match.row,
                games: listGameRows(database, match.row.id)
              },
              now
            )
          }
        })
      : await this.session.mutateGuarded(
          context.tournament.revision,
          'ROUND_RESULT_ENTERED',
          'MATCH',
          match.row.id,
          {
            roundNumber: input.roundNumber,
            tableNumber: input.tableNumber,
            result: input.result
          },
          ({ database, now }) => {
            updateGameResult(database, game.id, input.result, now)
            this.recomputeMatch(
              database,
              context.tournament,
              {
                row: match.row,
                games: listGameRows(database, match.row.id)
              },
              now
            )
          }
        )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      retroactive ? 'ROUND_RESULT_CORRECTED' : 'ROUND_RESULT_ENTERED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async enterBoardResult(input: BoardResultInput): Promise<MutationResult> {
    const { context, round, retroactive } = await this.roundMutationContext(
      input.roundNumber
    )

    if (context.tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_MODE', 'Individual matches have a single result')
    }

    const match = round.matches.find(
      (candidate) => candidate.row.table_number === input.tableNumber
    )

    if (match === undefined) {
      throw new AppError('MATCH_NOT_FOUND', `Table ${input.tableNumber} does not exist`)
    }

    if (match.row.bye_type !== 'NONE') {
      throw new AppError('INVALID_MATCH', 'A bye or forfeit has no board result')
    }

    const game = match.games.find(
      (candidate) => candidate.board_number === input.boardNumber
    )

    if (game === undefined) {
      throw new AppError('BOARD_NOT_FOUND', `Board ${input.boardNumber} does not exist`)
    }

    if (input.result === 'BYE') {
      throw new AppError('INVALID_RESULT', 'BYE is not a board result')
    }

    const overTheBoard =
      input.result === '1-0' ||
      input.result === '0-1' ||
      input.result === '1/2-1/2'

    if (
      overTheBoard &&
      (game.white_player_id === null || game.black_player_id === null)
    ) {
      throw new AppError(
        'INVALID_RESULT',
        'A vacancy is a forfeit and cannot receive an over-the-board result'
      )
    }

    if (
      input.result === '1F-0F' &&
      game.white_player_id === null
    ) {
      throw new AppError(
        'INVALID_RESULT',
        'The vacant White side cannot win by forfeit'
      )
    }

    if (
      input.result === '0F-1F' &&
      game.black_player_id === null
    ) {
      throw new AppError(
        'INVALID_RESULT',
        'The vacant Black side cannot win by forfeit'
      )
    }

    const task = ({ database, now }: { database: SqliteDatabase; now: string }): void => {
      updateGameResult(database, game.id, input.result, now)
      this.recomputeMatch(
        database,
        context.tournament,
        {
          row: match.row,
          games: listGameRows(database, match.row.id)
        },
        now
      )
    }
    const mutation = retroactive
      ? await this.session.snapshotAndMutate({
          reason: 'RETROACTIVE_CORRECTION',
          roundNumber: input.roundNumber,
          expectedRevision: context.tournament.revision,
          action: 'ROUND_BOARD_CORRECTED',
          entityType: 'GAME',
          entityId: game.id,
          payload: {
            roundNumber: input.roundNumber,
            tableNumber: input.tableNumber,
            boardNumber: input.boardNumber,
            result: input.result
          },
          task
        })
      : await this.session.mutateGuarded(
          context.tournament.revision,
          'ROUND_BOARD_ENTERED',
          'GAME',
          game.id,
          {
            roundNumber: input.roundNumber,
            tableNumber: input.tableNumber,
            boardNumber: input.boardNumber,
            result: input.result
          },
          task
        )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      retroactive ? 'ROUND_BOARD_CORRECTED' : 'ROUND_BOARD_ENTERED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async matchForfeit(input: MatchForfeitInput): Promise<MutationResult> {
    const { context, round, retroactive } = await this.roundMutationContext(
      input.roundNumber
    )
    const tournament = context.tournament
    const match = round.matches.find(
      (candidate) => candidate.row.table_number === input.tableNumber
    )

    if (match === undefined) {
      throw new AppError('MATCH_NOT_FOUND', `Table ${input.tableNumber} does not exist`)
    }

    if (match.row.bye_type !== 'NONE') {
      throw new AppError('INVALID_MATCH', 'This match is already a bye or forfeit')
    }

    if (
      input.winnerEntityId !== null &&
      input.winnerEntityId !== match.row.white_entity_id &&
      input.winnerEntityId !== match.row.black_entity_id
    ) {
      throw new AppError(
        'INVALID_WINNER',
        'The forfeit winner must be one of the two participants'
      )
    }

    if (input.winnerEntityId !== null) {
      if (match.games.length === 0) {
        throw new AppError(
          'INVALID_MATCH',
          'A match without boards cannot receive a board forfeit'
        )
      }

      const winnerId = input.winnerEntityId
      const task = ({ database, now }: { database: SqliteDatabase; now: string }): void => {
        updateMatchShape(database, match.row.id, {
          whiteEntityId: match.row.white_entity_id,
          blackEntityId: match.row.black_entity_id,
          byeType: 'NONE',
          origin: 'MANUAL',
          isManual: true,
          updatedAt: now
        })

        for (const game of match.games) {
          const whiteIsHome = game.board_number % 2 === 1
          const homeWins = winnerId === match.row.white_entity_id
          const winnerIsWhite = homeWins ? whiteIsHome : !whiteIsHome
          updateGameResult(
            database,
            game.id,
            winnerIsWhite ? '1F-0F' : '0F-1F',
            now
          )
        }

        this.recomputeMatch(
          database,
          tournament,
          {
            row: match.row,
            games: listGameRows(database, match.row.id)
          },
          now
        )
      }
      const mutation = retroactive
        ? await this.session.snapshotAndMutate({
            reason: 'RETROACTIVE_CORRECTION',
            roundNumber: input.roundNumber,
            expectedRevision: context.tournament.revision,
            action: 'ROUND_MATCH_FORFEIT',
            entityType: 'MATCH',
            entityId: match.row.id,
            payload: input,
            task
          })
        : await this.session.mutateGuarded(
            context.tournament.revision,
            'ROUND_MATCH_FORFEIT',
            'MATCH',
            match.row.id,
            input,
            task
          )

      this.emit(
        mutation.tournamentId,
        mutation.revision,
        'ROUND_MATCH_FORFEIT',
        input.roundNumber
      )
      return { revision: mutation.revision, tournamentId: mutation.tournamentId }
    }

    if (input.winnerEntityId === null && match.row.black_entity_id === null) {
      throw new AppError(
        'INVALID_WINNER',
        'A single-sided match needs a forfeit winner'
      )
    }

    const forfeitLineups = lineupsFromMatch(match, tournament.boardsPerTeam)
    const games: PlannedGame[] =
      tournament.mode === 'TEAM'
        ? this.plannedGamesForTeam(
            context,
            input.roundNumber,
            match.row.white_entity_id,
            match.row.black_entity_id ?? match.row.white_entity_id,
            forfeitLineups.home,
            forfeitLineups.away
          ).map((game) => ({ ...game, result: '0F-0F' as GameResult }))
        : [
            {
              boardNumber: 1,
              whitePlayerId: match.row.white_entity_id,
              blackPlayerId: match.row.black_entity_id,
              result: '0F-0F'
            }
          ]
    const doubleForfeit = scoreMatch({
      mode: tournament.mode,
      byeType: 'NONE',
      whiteEntityId: match.row.white_entity_id,
      blackEntityId: match.row.black_entity_id,
      result: '0F-0F',
      games,
      byePointsMode: tournament.byePointsMode,
      boardsPerTeam: tournament.boardsPerTeam,
      scoringGame: tournament.scoringGame,
      scoringMatch: tournament.scoringMatch
    })
    const task = ({ database, now }: { database: SqliteDatabase; now: string }): void => {
      updateMatchShape(database, match.row.id, {
        whiteEntityId: match.row.white_entity_id,
        blackEntityId: match.row.black_entity_id,
        byeType: 'NONE',
        origin: 'MANUAL',
        isManual: true,
        updatedAt: now
      })
      deleteGamesForMatch(database, match.row.id)

      for (const game of games) {
        insertGameRow(database, {
          id: randomUUID(),
          match_id: match.row.id,
          board_number: game.boardNumber,
          white_player_id: game.whitePlayerId,
          black_player_id: game.blackPlayerId,
          result: game.result,
          created_at: now,
          updated_at: now
        })
      }

      updateMatchTotals(database, match.row.id, {
        whiteMatchPointsX2: doubleForfeit.whiteMatchPointsX2,
        blackMatchPointsX2: doubleForfeit.blackMatchPointsX2,
        whiteBoardPointsX2: doubleForfeit.whiteBoardPointsX2,
        blackBoardPointsX2: doubleForfeit.blackBoardPointsX2,
        updatedAt: now
      })
    }
    const mutation = retroactive
      ? await this.session.snapshotAndMutate({
          reason: 'RETROACTIVE_CORRECTION',
          roundNumber: input.roundNumber,
          expectedRevision: context.tournament.revision,
          action: 'ROUND_MATCH_DOUBLE_FORFEIT',
          entityType: 'MATCH',
          entityId: match.row.id,
          payload: input,
          task
        })
      : await this.session.mutateGuarded(
          context.tournament.revision,
          'ROUND_MATCH_DOUBLE_FORFEIT',
          'MATCH',
          match.row.id,
          input,
          task
        )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      'ROUND_MATCH_DOUBLE_FORFEIT',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async saveLineups(input: SaveLineupsInput): Promise<MutationResult> {
    const context = await this.loadContext()
    ensureActive(context.tournament)

    if (context.tournament.mode !== 'TEAM') {
      throw new AppError('INVALID_MODE', 'Lineups exist in team tournaments only')
    }

    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === input.roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${input.roundNumber} does not exist`)
    }

    const match = round.matches.find(
      (candidate) => candidate.row.table_number === input.tableNumber
    )

    if (match === undefined) {
      throw new AppError('MATCH_NOT_FOUND', `Table ${input.tableNumber} does not exist`)
    }

    if (match.row.bye_type !== 'NONE' || match.row.black_entity_id === null) {
      throw new AppError('INVALID_MATCH', 'A bye or single-sided forfeit has no lineup')
    }

    const boards = context.tournament.boardsPerTeam

    if (
      input.homePlayerIds.length !== boards ||
      input.awayPlayerIds.length !== boards
    ) {
      throw new AppError(
        'INVALID_LINEUP',
        `A lineup must contain exactly ${boards} slots`
      )
    }

    const rosterOf = (teamId: string): PlayerRecord[] =>
      context.players
        .filter(
          (player) =>
            player.teamId === teamId &&
            player.rosterOrder !== null &&
            player.isActive &&
            !player.pausedRounds.includes(input.roundNumber)
        )
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))

    const validateLineup = (
      teamId: string,
      lineup: readonly (string | null)[]
    ): (string | null)[] => {
      const roster = rosterOf(teamId)
      const byId = new Map(roster.map((player) => [player.id, player]))
      const seen = new Set<string>()
      const result: (string | null)[] = []

      for (const playerId of lineup) {
        if (playerId === null) {
          result.push(null)
          continue
        }

        const player = byId.get(playerId)

        if (player === undefined) {
          throw new AppError(
            'INVALID_LINEUP',
            `Player ${playerId} is not available for this team in round ${input.roundNumber}`
          )
        }

        if (seen.has(playerId)) {
          throw new AppError('INVALID_LINEUP', 'A player appears twice in the same lineup')
        }

        seen.add(playerId)
        result.push(playerId)
      }

      if (context.tournament.enforceBoardOrder) {
        const ordered = [...result].sort((left, right) => {
          if (left === null) return 1
          if (right === null) return -1
          return (
            (byId.get(left)?.rosterOrder ?? 0) -
            (byId.get(right)?.rosterOrder ?? 0)
          )
        })

        return ordered
      }

      return result
    }

    const home = validateLineup(match.row.white_entity_id, input.homePlayerIds)
    const away = validateLineup(
      match.row.black_entity_id,
      input.awayPlayerIds
    )
    const oldGames = new Map(
      match.games.map((game) => [game.board_number, game])
    )
    const games = this.plannedGamesForTeam(
      context,
      input.roundNumber,
      match.row.white_entity_id,
      match.row.black_entity_id,
      home,
      away
    ).map((game) => {
      const old = oldGames.get(game.boardNumber)

      if (
        old !== undefined &&
        old.white_player_id === game.whitePlayerId &&
        old.black_player_id === game.blackPlayerId &&
        old.result !== 'PENDING'
      ) {
        return { ...game, result: gameResult(old) }
      }

      return game
    })
    const correct = round.row.status !== 'DRAFT'

    if (correct && input.confirmCorrection !== true) {
      throw new AppError(
        'CORRECTION_CONFIRMATION_REQUIRED',
        'Changing a lineup after publication requires explicit confirmation'
      )
    }

    const task = ({ database, now }: { database: SqliteDatabase; now: string }): void => {
      deleteGamesForMatch(database, match.row.id)

      for (const game of games) {
        insertGameRow(database, {
          id: randomUUID(),
          match_id: match.row.id,
          board_number: game.boardNumber,
          white_player_id: game.whitePlayerId,
          black_player_id: game.blackPlayerId,
          result: game.result,
          created_at: now,
          updated_at: now
        })
      }

      this.recomputeMatch(
        database,
        context.tournament,
        {
          row: match.row,
          games: listGameRows(database, match.row.id)
        },
        now
      )

      if (round.row.status === 'COMPLETED') {
        updateRoundStatus(database, round.row.id, 'PUBLISHED', 'completed_at', null)

        if (context.tournament.status === 'COMPLETED') {
          updateTournamentStatus(database, 'ACTIVE')
        }
      }
    }
    const action = correct ? 'ROUND_LINEUPS_CORRECTED' : 'ROUND_LINEUPS_UPDATED'
    const mutation = correct
      ? await this.session.snapshotAndMutate({
          reason: 'RETROACTIVE_CORRECTION',
          roundNumber: input.roundNumber,
          expectedRevision: context.tournament.revision,
          action,
          entityType: 'MATCH',
          entityId: match.row.id,
          payload: input,
          task
        })
      : await this.session.mutateGuarded(
          context.tournament.revision,
          action,
          'MATCH',
          match.row.id,
          input,
          task
        )

    this.emit(mutation.tournamentId, mutation.revision, action, input.roundNumber)
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async acknowledgeWarning(
    input: AcknowledgeWarningInput
  ): Promise<MutationResult> {
    const context = await this.loadContext()
    const round = context.rounds.find(
      (candidate) => candidate.row.round_number === input.roundNumber
    )

    if (round === undefined) {
      throw new AppError('ROUND_NOT_FOUND', `Round ${input.roundNumber} does not exist`)
    }

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'ROUND_WARNING_ACKNOWLEDGED',
      'PAIRING_WARNING',
      input.warningId,
      input,
      ({ database }) => {
        const updated = acknowledgeWarningRow(
          database,
          round.row.id,
          input.warningId
        )

        if (!updated) {
          throw new AppError('WARNING_NOT_FOUND', 'Pairing warning does not exist')
        }
      }
    )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      'ROUND_WARNING_ACKNOWLEDGED',
      input.roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }

  async setAvailability(input: AvailabilityInput): Promise<MutationResult> {
    const context = await this.loadContext()
    const tournament = context.tournament
    const roundNumber = input.roundNumber

    if (
      (input.action === 'PAUSE_ROUND' || input.action === 'UNPAUSE_ROUND') &&
      roundNumber === undefined
    ) {
      throw new AppError(
        'INVALID_INPUT',
        'A pause or unpause action requires a round number'
      )
    }

    if (roundNumber !== undefined) {
      const generated = context.rounds.find(
        (round) =>
          round.row.round_number === roundNumber &&
          round.row.status !== 'DRAFT'
      )

      if (generated !== undefined) {
        throw new AppError(
          'ROUND_ALREADY_GENERATED',
          'Availability for an already generated round must be changed by regenerating that round'
        )
      }
    }

    const mutation = await this.session.mutateGuarded(
      context.tournament.revision,
      'AVAILABILITY_UPDATED',
      tournament.mode === 'INDIVIDUAL' ? 'PLAYER' : 'TEAM',
      input.entityId,
      input,
      ({ database, now }) => {
        if (tournament.mode === 'INDIVIDUAL') {
          const player = context.players.find(
            (candidate) => candidate.id === input.entityId
          )

          if (player === undefined) {
            throw new AppError('PLAYER_NOT_FOUND', 'Player does not exist')
          }

          let paused = [...player.pausedRounds]
          let active = player.isActive

          if (input.action === 'PAUSE_ROUND') {
            paused = [...new Set([...paused, roundNumber as number])].sort(
              (left, right) => left - right
            )
          } else if (input.action === 'UNPAUSE_ROUND') {
            paused = paused.filter((value) => value !== roundNumber)
          } else if (input.action === 'WITHDRAW') {
            active = false
          } else {
            active = true
          }

          updatePlayerAvailability(database, player.id, active, paused, now)
          return
        }

        const team = context.teams.find(
          (candidate) => candidate.id === input.entityId
        )

        if (team === undefined) {
          throw new AppError('TEAM_NOT_FOUND', 'Team does not exist')
        }

        let paused = [...team.pausedRounds]
        let withdrawn = team.isWithdrawn

        if (input.action === 'PAUSE_ROUND') {
          paused = [...new Set([...paused, roundNumber as number])].sort(
            (left, right) => left - right
          )
        } else if (input.action === 'UNPAUSE_ROUND') {
          paused = paused.filter((value) => value !== roundNumber)
        } else if (input.action === 'WITHDRAW') {
          withdrawn = true
        } else {
          withdrawn = false
        }

        updateTeamAvailability(database, team.id, withdrawn, paused)
      }
    )

    this.emit(
      mutation.tournamentId,
      mutation.revision,
      'AVAILABILITY_UPDATED',
      roundNumber
    )
    return { revision: mutation.revision, tournamentId: mutation.tournamentId }
  }
}

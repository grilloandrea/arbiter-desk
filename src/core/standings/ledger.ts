import type { EntityId, GameResult, PairingMode } from '../types'
import type {
  EncounterOrigin,
  EncounterRecord,
  StandingsConfig,
  StandingsMatch,
  StandingsParticipant,
  StandingsRound,
  StandingsWarning
} from './types'
import {
  GAME_SCALES,
  MATCH_SCALES,
  boardGamePoints,
  isForfeitResult,
  individualUnplayedPointsX2,
  matchPointsFromGamePoints,
  teamUnplayedAwardX2,
  type ScoreScale
} from './scoring'

export interface LedgerEntry {
  readonly participant: StandingsParticipant
  readonly encounters: EncounterRecord[]
  scoreX2: number
  gamePointsX2: number
  matchPointsX2: number | null
  byeCount: number
  forfeitCount: number
  overTheBoardWins: number
  overTheBoardDraws: number
  overTheBoardLosses: number
}

export interface LedgerBuild {
  readonly entries: ReadonlyMap<EntityId, LedgerEntry>
  readonly entryList: readonly LedgerEntry[]
  readonly warnings: readonly StandingsWarning[]
}

function createEntry(participant: StandingsParticipant): LedgerEntry {
  return {
    participant,
    encounters: [],
    scoreX2: 0,
    gamePointsX2: 0,
    matchPointsX2: null,
    byeCount: 0,
    forfeitCount: 0,
    overTheBoardWins: 0,
    overTheBoardDraws: 0,
    overTheBoardLosses: 0
  }
}

function record(entry: LedgerEntry, encounter: EncounterRecord, mode: PairingMode): void {
  entry.encounters.push(encounter)
  entry.gamePointsX2 += encounter.ownGamePointsX2
  entry.overTheBoardWins += encounter.overTheBoardWins
  entry.overTheBoardDraws += encounter.overTheBoardDraws
  entry.overTheBoardLosses += encounter.overTheBoardLosses

  if (mode === 'TEAM') {
    const matchPoints = encounter.ownMatchPointsX2 ?? 0
    entry.matchPointsX2 = (entry.matchPointsX2 ?? 0) + matchPoints
    entry.scoreX2 += matchPoints
  } else {
    entry.scoreX2 += encounter.ownGamePointsX2
  }

  if (
    encounter.byeType === 'PAIRING_BYE' ||
    encounter.byeType === 'REQUESTED_BYE' ||
    encounter.byeType === 'SCHEDULED_BYE'
  ) {
    entry.byeCount += 1
  }

  if (encounter.byeType === 'FORFEIT' || encounter.forfeitedBoards > 0) {
    entry.forfeitCount += 1
  }
}

interface IndividualStats {
  readonly wins: number
  readonly draws: number
  readonly losses: number
  readonly blackWins: number
}

function individualStats(result: GameResult, color: 'W' | 'B'): IndividualStats {
  if (result === '1-0') {
    return {
      wins: color === 'W' ? 1 : 0,
      draws: 0,
      losses: color === 'B' ? 1 : 0,
      blackWins: 0
    }
  }

  if (result === '0-1') {
    return {
      wins: color === 'B' ? 1 : 0,
      draws: 0,
      losses: color === 'W' ? 1 : 0,
      blackWins: color === 'B' ? 1 : 0
    }
  }

  if (result === '1/2-1/2') {
    return { wins: 0, draws: 1, losses: 0, blackWins: 0 }
  }

  return { wins: 0, draws: 0, losses: 0, blackWins: 0 }
}

function pendingWarning(
  roundNumber: number,
  tableNumber: number,
  entityIds: readonly EntityId[]
): StandingsWarning {
  return {
    code: 'PENDING_RESULTS',
    severity: 'INFO',
    message: `Round ${roundNumber} table ${tableNumber} has a pending result.`,
    entityIds
  }
}

function doubleForfeitWarning(
  roundNumber: number,
  tableNumber: number,
  entityIds: readonly EntityId[]
): StandingsWarning {
  return {
    code: 'DOUBLE_FORFEIT',
    severity: 'WARNING',
    message: `Round ${roundNumber} table ${tableNumber} contains a double forfeit board.`,
    entityIds
  }
}

function individualEncounter(
  roundNumber: number,
  match: StandingsMatch,
  color: 'W' | 'B',
  ownPointsX2: number,
  opponentPointsX2: number,
  origin: EncounterOrigin,
  isVirtual: boolean,
  pending: boolean,
  stats: IndividualStats
): EncounterRecord {
  return {
    roundNumber,
    tableNumber: match.tableNumber,
    opponentId: isVirtual
      ? null
      : color === 'W'
        ? match.blackEntityId
        : match.whiteEntityId,
    color,
    byeType: match.byeType,
    isVirtual,
    origin,
    ownGamePointsX2: ownPointsX2,
    opponentGamePointsX2: opponentPointsX2,
    ownMatchPointsX2: null,
    opponentMatchPointsX2: null,
    boards: origin === 'BYE' ? 0 : 1,
    forfeitedBoards: origin === 'FORFEIT' ? 1 : 0,
    hasPendingBoards: pending,
    overTheBoardWins: stats.wins,
    overTheBoardDraws: stats.draws,
    overTheBoardLosses: stats.losses,
    blackWins: stats.blackWins
  }
}

function buildIndividualMatch(
  roundNumber: number,
  match: StandingsMatch,
  entries: ReadonlyMap<EntityId, LedgerEntry>,
  config: StandingsConfig,
  gameScale: ScoreScale,
  warnings: StandingsWarning[]
): void {
  const whiteEntry = entries.get(match.whiteEntityId)

  if (whiteEntry === undefined) {
    return
  }

  if (match.byeType !== 'NONE') {
    const points =
      match.byeType === 'REQUESTED_BYE' &&
      match.requestedByePointsX2 !== undefined
        ? match.requestedByePointsX2
        : individualUnplayedPointsX2(
            match.byeType,
            config.byePointsMode,
            gameScale
          )
    const origin: EncounterOrigin = match.byeType === 'FORFEIT' ? 'FORFEIT' : 'BYE'
    const winnerId =
      match.forfeitWinnerEntityId ??
      (match.blackEntityId === null ? match.whiteEntityId : null)

    if (winnerId === null) {
      return
    }

    const winnerEntry = entries.get(winnerId)

    if (winnerEntry === undefined) {
      return
    }

    const winnerColor: 'W' | 'B' = winnerId === match.whiteEntityId ? 'W' : 'B'
    const emptyStats: IndividualStats = {
      wins: 0,
      draws: 0,
      losses: 0,
      blackWins: 0
    }

    record(
      winnerEntry,
      individualEncounter(
        roundNumber,
        match,
        winnerColor,
        points,
        0,
        origin,
        true,
        false,
        emptyStats
      ),
      'INDIVIDUAL'
    )

    if (match.blackEntityId !== null) {
      const loserId =
        winnerId === match.whiteEntityId ? match.blackEntityId : match.whiteEntityId
      const loserEntry = entries.get(loserId)

      if (loserEntry !== undefined) {
        const loserColor: 'W' | 'B' = loserId === match.whiteEntityId ? 'W' : 'B'

        record(
          loserEntry,
          individualEncounter(
            roundNumber,
            match,
            loserColor,
            0,
            points,
            origin,
            true,
            false,
            emptyStats
          ),
          'INDIVIDUAL'
        )
      }
    }

    return
  }

  const result: GameResult = match.result ?? 'PENDING'
  const points = boardGamePoints(result, gameScale)
  const forfeit = isForfeitResult(result)
  const pending = result === 'PENDING'
  const origin: EncounterOrigin = pending ? 'PENDING' : forfeit ? 'FORFEIT' : 'BOARD'

  if (pending) {
    warnings.push(
      pendingWarning(roundNumber, match.tableNumber, [
        match.whiteEntityId,
        ...(match.blackEntityId === null ? [] : [match.blackEntityId])
      ])
    )
  }

  if (result === '0F-0F') {
    warnings.push(
      doubleForfeitWarning(roundNumber, match.tableNumber, [
        match.whiteEntityId,
        ...(match.blackEntityId === null ? [] : [match.blackEntityId])
      ])
    )
  }

  record(
    whiteEntry,
    individualEncounter(
      roundNumber,
      match,
      'W',
      points.whiteX2,
      points.blackX2,
      origin,
      forfeit,
      pending,
      individualStats(result, 'W')
    ),
    'INDIVIDUAL'
  )

  if (match.blackEntityId === null) {
    return
  }

  const blackEntry = entries.get(match.blackEntityId)

  if (blackEntry === undefined) {
    return
  }

  record(
    blackEntry,
    individualEncounter(
      roundNumber,
      match,
      'B',
      points.blackX2,
      points.whiteX2,
      origin,
      forfeit,
      pending,
      individualStats(result, 'B')
    ),
    'INDIVIDUAL'
  )
}

interface TeamSideStats {
  wins: number
  draws: number
  losses: number
  blackWins: number
}

function emptyTeamStats(): TeamSideStats {
  return { wins: 0, draws: 0, losses: 0, blackWins: 0 }
}

interface TeamMatchAggregate {
  readonly homeGamePointsX2: number
  readonly awayGamePointsX2: number
  readonly homeStats: TeamSideStats
  readonly awayStats: TeamSideStats
  readonly boards: number
  readonly forfeitedBoards: number
  readonly doubleForfeitBoards: number
  readonly pending: boolean
  readonly doubleForfeitOnly: boolean
  readonly origin: EncounterOrigin
}

function aggregateTeamGames(
  match: StandingsMatch,
  gameScale: ScoreScale
): TeamMatchAggregate {
  const games = [...(match.games ?? [])].sort(
    (left, right) => left.boardNumber - right.boardNumber
  )

  let homeGamePointsX2 = 0
  let awayGamePointsX2 = 0
  let forfeitedBoards = 0
  let doubleForfeitBoards = 0
  let overTheBoardSeen = false
  let forfeitSeen = false
  let pending = false

  const home = emptyTeamStats()
  const away = emptyTeamStats()

  for (const game of games) {
    const points = boardGamePoints(game.result, gameScale)
    const homeIsWhite = game.boardNumber % 2 === 1

    if (homeIsWhite) {
      homeGamePointsX2 += points.whiteX2
      awayGamePointsX2 += points.blackX2
    } else {
      homeGamePointsX2 += points.blackX2
      awayGamePointsX2 += points.whiteX2
    }

    if (points.forfeit) {
      forfeitedBoards += 1
      forfeitSeen = true
    }

    if (game.result === '0F-0F') {
      doubleForfeitBoards += 1
    }

    if (points.overTheBoard) {
      overTheBoardSeen = true
    }

    if (points.pending) {
      pending = true
    }

    if (!points.overTheBoard) {
      continue
    }

    const homeWon =
      (homeIsWhite && game.result === '1-0') ||
      (!homeIsWhite && game.result === '0-1')
    const awayWon =
      (homeIsWhite && game.result === '0-1') ||
      (!homeIsWhite && game.result === '1-0')
    const drawn = game.result === '1/2-1/2'

    if (drawn) {
      home.draws += 1
      away.draws += 1
    } else if (homeWon) {
      home.wins += 1
      away.losses += 1
    } else if (awayWon) {
      away.wins += 1
      home.losses += 1
    }

    if (game.result === '0-1') {
      if (homeIsWhite) {
        away.blackWins += 1
      } else {
        home.blackWins += 1
      }
    }
  }

  const allDoubleForfeit =
    games.length > 0 && doubleForfeitBoards === games.length

  const origin: EncounterOrigin = overTheBoardSeen
    ? 'BOARD'
    : forfeitSeen
      ? 'FORFEIT'
      : 'PENDING'

  return {
    homeGamePointsX2,
    awayGamePointsX2,
    homeStats: home,
    awayStats: away,
    boards: games.length,
    forfeitedBoards,
    doubleForfeitBoards,
    pending,
    doubleForfeitOnly: allDoubleForfeit,
    origin
  }
}

function teamEncounter(
  roundNumber: number,
  match: StandingsMatch,
  side: 'WHITE' | 'BLACK',
  ownGamePointsX2: number,
  opponentGamePointsX2: number,
  ownMatchPointsX2: number,
  opponentMatchPointsX2: number,
  stats: TeamSideStats,
  aggregate: TeamMatchAggregate,
  isVirtual: boolean
): EncounterRecord {
  return {
    roundNumber,
    tableNumber: match.tableNumber,
    opponentId: isVirtual
      ? null
      : side === 'WHITE'
        ? match.blackEntityId
        : match.whiteEntityId,
    color: null,
    byeType: match.byeType,
    isVirtual,
    origin: aggregate.origin,
    ownGamePointsX2,
    opponentGamePointsX2,
    ownMatchPointsX2,
    opponentMatchPointsX2,
    boards: aggregate.boards,
    forfeitedBoards: aggregate.forfeitedBoards,
    hasPendingBoards: aggregate.pending,
    overTheBoardWins: stats.wins,
    overTheBoardDraws: stats.draws,
    overTheBoardLosses: stats.losses,
    blackWins: stats.blackWins
  }
}

function buildTeamMatch(
  roundNumber: number,
  match: StandingsMatch,
  entries: ReadonlyMap<EntityId, LedgerEntry>,
  config: StandingsConfig,
  gameScale: ScoreScale,
  matchScale: ScoreScale,
  warnings: StandingsWarning[]
): void {
  const whiteEntry = entries.get(match.whiteEntityId)

  if (whiteEntry === undefined) {
    return
  }

  const boardsPerTeam = config.boardsPerTeam ?? 0

  if (match.byeType !== 'NONE') {
    const winnerId =
      match.forfeitWinnerEntityId ??
      (match.blackEntityId === null ? match.whiteEntityId : null)

    if (winnerId === null) {
      return
    }

    const winnerEntry = entries.get(winnerId)

    if (winnerEntry === undefined) {
      return
    }

    const award =
      match.byeType === 'REQUESTED_BYE' &&
      match.requestedByePointsX2 !== undefined
        ? {
            matchPointsX2: match.requestedByePointsX2,
            boardPointsX2: 0
          }
        : teamUnplayedAwardX2(
            match.byeType,
            config.byePointsMode,
            boardsPerTeam,
            gameScale,
            matchScale
          )
    const origin: EncounterOrigin = match.byeType === 'FORFEIT' ? 'FORFEIT' : 'BYE'
    const emptyAggregate: TeamMatchAggregate = {
      homeGamePointsX2:
        winnerId === match.whiteEntityId ? award.boardPointsX2 : 0,
      awayGamePointsX2:
        winnerId === match.blackEntityId ? award.boardPointsX2 : 0,
      homeStats: emptyTeamStats(),
      awayStats: emptyTeamStats(),
      boards: match.byeType === 'FORFEIT' ? boardsPerTeam : 0,
      forfeitedBoards: match.byeType === 'FORFEIT' ? boardsPerTeam : 0,
      doubleForfeitBoards: 0,
      pending: false,
      doubleForfeitOnly: false,
      origin
    }

    record(
      winnerEntry,
      teamEncounter(
        roundNumber,
        match,
        winnerId === match.whiteEntityId ? 'WHITE' : 'BLACK',
        award.boardPointsX2,
        0,
        award.matchPointsX2,
        0,
        emptyTeamStats(),
        emptyAggregate,
        true
      ),
      'TEAM'
    )

    if (match.blackEntityId !== null) {
      const loserId =
        winnerId === match.whiteEntityId ? match.blackEntityId : match.whiteEntityId
      const loserEntry = entries.get(loserId)

      if (loserEntry !== undefined) {
        record(
          loserEntry,
          teamEncounter(
            roundNumber,
            match,
            loserId === match.whiteEntityId ? 'WHITE' : 'BLACK',
            0,
            award.boardPointsX2,
            0,
            award.matchPointsX2,
            emptyTeamStats(),
            emptyAggregate,
            true
          ),
          'TEAM'
        )
      }
    }

    return
  }

  const aggregate = aggregateTeamGames(match, gameScale)
  const matchPoints = matchPointsFromGamePoints(
    aggregate.homeGamePointsX2,
    aggregate.awayGamePointsX2,
    matchScale,
    aggregate.boards > 0 && !aggregate.doubleForfeitOnly && !aggregate.pending
  )

  if (aggregate.pending) {
    warnings.push(
      pendingWarning(roundNumber, match.tableNumber, [
        match.whiteEntityId,
        ...(match.blackEntityId === null ? [] : [match.blackEntityId])
      ])
    )
  }

  if (aggregate.doubleForfeitBoards > 0) {
    warnings.push(
      doubleForfeitWarning(roundNumber, match.tableNumber, [
        match.whiteEntityId,
        ...(match.blackEntityId === null ? [] : [match.blackEntityId])
      ])
    )
  }

  record(
    whiteEntry,
    teamEncounter(
      roundNumber,
      match,
      'WHITE',
      aggregate.homeGamePointsX2,
      aggregate.awayGamePointsX2,
      matchPoints.whiteX2,
      matchPoints.blackX2,
      aggregate.homeStats,
      aggregate,
      false
    ),
    'TEAM'
  )

  if (match.blackEntityId === null) {
    return
  }

  const blackEntry = entries.get(match.blackEntityId)

  if (blackEntry === undefined) {
    return
  }

  record(
    blackEntry,
    teamEncounter(
      roundNumber,
      match,
      'BLACK',
      aggregate.awayGamePointsX2,
      aggregate.homeGamePointsX2,
      matchPoints.blackX2,
      matchPoints.whiteX2,
      aggregate.awayStats,
      aggregate,
      false
    ),
    'TEAM'
  )
}

/**
 * Builds the per-participant encounter ledger from source results. No value is
 * reused from a previous call, so any historical correction is reflected in
 * every dependent calculation.
 */
export function buildLedgers(
  participants: readonly StandingsParticipant[],
  rounds: readonly StandingsRound[],
  config: StandingsConfig
): LedgerBuild {
  const entries = new Map<EntityId, LedgerEntry>()
  const warnings: StandingsWarning[] = []

  for (const participant of participants) {
    entries.set(participant.id, createEntry(participant))
  }

  const gameScale = GAME_SCALES[config.scoringGame]
  const matchScale = MATCH_SCALES[config.scoringMatch]

  for (const round of rounds) {
    const matches = [...round.matches].sort(
      (left, right) => left.tableNumber - right.tableNumber
    )

    for (const match of matches) {
      if (config.mode === 'INDIVIDUAL') {
        buildIndividualMatch(
          round.roundNumber,
          match,
          entries,
          config,
          gameScale,
          warnings
        )
      } else {
        buildTeamMatch(
          round.roundNumber,
          match,
          entries,
          config,
          gameScale,
          matchScale,
          warnings
        )
      }
    }
  }

  const entryList = [...entries.values()]

  if (config.mode === 'TEAM') {
    for (const entry of entryList) {
      entry.matchPointsX2 = entry.matchPointsX2 ?? 0
    }
  }

  const sortedWarnings = [...warnings].sort((left, right) => {
    const codeOrder = left.code < right.code ? -1 : left.code > right.code ? 1 : 0

    if (codeOrder !== 0) {
      return codeOrder
    }

    const messageOrder =
      left.message < right.message ? -1 : left.message > right.message ? 1 : 0

    if (messageOrder !== 0) {
      return messageOrder
    }

    return left.entityIds.join('\u0000') < right.entityIds.join('\u0000') ? -1 : 1
  })

  return { entries, entryList, warnings: sortedWarnings }
}

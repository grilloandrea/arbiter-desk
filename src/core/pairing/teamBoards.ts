import type {
  EntityId,
  GameResult,
  RosterPlayer,
  TeamAverageElo,
  TeamBoardGame,
  TeamGamesInput
} from '../types'

function assertPositiveInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new RangeError(`${label} must be a positive integer`)
  }
}

function assertRoster(roster: readonly RosterPlayer[]): void {
  const ids = new Set<string>()
  const orders = new Set<number>()

  for (const player of roster) {
    if (player.id.trim() === '') {
      throw new Error('roster contains an empty player id')
    }

    if (ids.has(player.id)) {
      throw new Error(`roster contains a duplicate player id: ${player.id}`)
    }

    if (!Number.isInteger(player.rosterOrder) || player.rosterOrder < 1) {
      throw new Error(`invalid rosterOrder for ${player.id}`)
    }

    if (orders.has(player.rosterOrder)) {
      throw new Error(`duplicate rosterOrder: ${player.rosterOrder}`)
    }

    ids.add(player.id)
    orders.add(player.rosterOrder)
  }
}

export function computeTeamAverageElo(
  roster: readonly RosterPlayer[],
  boardsPerTeam: number
): TeamAverageElo {
  assertPositiveInteger(boardsPerTeam, 'boardsPerTeam')
  assertRoster(roster)

  const selected = roster
    .filter((player) => player.isActive)
    .sort((left, right) => left.rosterOrder - right.rosterOrder)
    .slice(0, boardsPerTeam)

  const sum = selected.reduce((total, player) => total + player.elo, 0)

  return {
    sum,
    count: selected.length,
    average: selected.length === 0 ? 0 : sum / selected.length
  }
}

export interface TeamFormationInput {
  readonly roster: readonly RosterPlayer[]
  readonly boardsPerTeam: number
  readonly enforceBoardOrder: boolean
  readonly selectedPlayerIds?: readonly EntityId[]
}

/**
 * Produces a board-ordered lineup of exactly `boardsPerTeam` slots. Missing
 * slots are represented by null and become forfeits in `buildTeamGames`.
 */
export function selectTeamFormation(
  input: TeamFormationInput
): readonly (EntityId | null)[] {
  const { roster, boardsPerTeam, enforceBoardOrder, selectedPlayerIds } = input

  assertPositiveInteger(boardsPerTeam, 'boardsPerTeam')
  assertRoster(roster)

  const byId = new Map(roster.map((player) => [player.id, player]))
  let selected: RosterPlayer[]

  if (selectedPlayerIds === undefined) {
    selected = roster
      .filter((player) => player.isActive)
      .sort((left, right) => left.rosterOrder - right.rosterOrder)
      .slice(0, boardsPerTeam)
  } else {
    if (selectedPlayerIds.length > boardsPerTeam) {
      throw new Error('selectedPlayerIds cannot exceed boardsPerTeam')
    }

    const unique = new Set(selectedPlayerIds)

    if (unique.size !== selectedPlayerIds.length) {
      throw new Error('selectedPlayerIds contains duplicates')
    }

    selected = selectedPlayerIds.map((playerId) => {
      const player = byId.get(playerId)

      if (player === undefined) {
        throw new Error(`selected player is not in the roster: ${playerId}`)
      }

      if (!player.isActive) {
        throw new Error(`selected player is not active: ${playerId}`)
      }

      return player
    })

    if (enforceBoardOrder) {
      selected.sort((left, right) => left.rosterOrder - right.rosterOrder)
    }
  }

  const lineup: (EntityId | null)[] = selected.map((player) => player.id)

  while (lineup.length < boardsPerTeam) {
    lineup.push(null)
  }

  return lineup
}

export function whiteTeamForBoard(
  homeTeamId: EntityId,
  awayTeamId: EntityId,
  boardNumber: number
): EntityId {
  assertPositiveInteger(boardNumber, 'boardNumber')
  return boardNumber % 2 === 1 ? homeTeamId : awayTeamId
}

function forfeitResult(
  whitePlayerId: EntityId | null,
  blackPlayerId: EntityId | null
): GameResult {
  if (whitePlayerId === null && blackPlayerId === null) {
    return '0F-0F'
  }

  if (whitePlayerId === null) {
    return '0F-1F'
  }

  if (blackPlayerId === null) {
    return '1F-0F'
  }

  return 'PENDING'
}

export function buildTeamGames(input: TeamGamesInput): readonly TeamBoardGame[] {
  const { boardsPerTeam, homeLineup, awayLineup } = input

  assertPositiveInteger(boardsPerTeam, 'boardsPerTeam')

  if (homeLineup.length !== boardsPerTeam || awayLineup.length !== boardsPerTeam) {
    throw new Error('lineups must contain exactly boardsPerTeam slots')
  }

  const games: TeamBoardGame[] = []

  for (let boardNumber = 1; boardNumber <= boardsPerTeam; boardNumber += 1) {
    const homePlayerId = homeLineup[boardNumber - 1] ?? null
    const awayPlayerId = awayLineup[boardNumber - 1] ?? null
    const homeIsWhite = boardNumber % 2 === 1
    const whitePlayerId = homeIsWhite ? homePlayerId : awayPlayerId
    const blackPlayerId = homeIsWhite ? awayPlayerId : homePlayerId

    games.push({
      boardNumber,
      whitePlayerId,
      blackPlayerId,
      result: forfeitResult(whitePlayerId, blackPlayerId)
    })
  }

  return games
}

export function invertGameResult(result: GameResult): GameResult {
  switch (result) {
    case '1-0':
      return '0-1'
    case '0-1':
      return '1-0'
    case '1F-0F':
      return '0F-1F'
    case '0F-1F':
      return '1F-0F'
    default:
      return result
  }
}

/**
 * Swaps colours on every board and mirrors decisive/forfeit results so the
 * recorded winner remains the same.
 */
export function invertTeamGames(
  games: readonly TeamBoardGame[]
): readonly TeamBoardGame[] {
  return games.map((game) => ({
    boardNumber: game.boardNumber,
    whitePlayerId: game.blackPlayerId,
    blackPlayerId: game.whitePlayerId,
    result: invertGameResult(game.result)
  }))
}

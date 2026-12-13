import type {
  PlayerSeed,
  RankedPlayer,
  RankedTeam,
  RankingRule,
  TeamSeed,
  TitleCategory
} from '../types'
import { compareNames, compareText, titleStrength } from '../utils/compare'
import { createSeededRandom, shuffleDeterministic } from '../utils/random'

const TITLE_CATEGORIES: readonly TitleCategory[] = [
  'GM',
  'IM',
  'FM',
  'CM',
  'M',
  'CN',
  '1N',
  '2N',
  '3N',
  'NC'
]

function assertValidRating(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer`)
  }
}

function isTitleCategory(value: string): value is TitleCategory {
  return (TITLE_CATEGORIES as readonly string[]).includes(value)
}

function assertUniqueIds(items: readonly { id: string }[], label: string): void {
  const ids = new Set<string>()

  for (const item of items) {
    if (item.id.trim() === '') {
      throw new Error(`${label} contains an empty id`)
    }

    if (ids.has(item.id)) {
      throw new Error(`${label} contains a duplicate id: ${item.id}`)
    }

    ids.add(item.id)
  }
}

function comparePlayerByRule(
  left: PlayerSeed,
  right: PlayerSeed,
  rule: RankingRule
): number {
  const leftFide = left.eloFide > 0
  const rightFide = right.eloFide > 0

  if (rule === 'FIDE_FIRST' && leftFide !== rightFide) {
    return leftFide ? -1 : 1
  }

  let leftRating: number
  let rightRating: number

  if (rule === 'FIDE_FSI' || rule === 'FIDE_FIRST') {
    leftRating = leftFide ? left.eloFide : left.eloFsi
    rightRating = rightFide ? right.eloFide : right.eloFsi
  } else {
    leftRating = left.eloFsi > 0 ? left.eloFsi : left.eloFide
    rightRating = right.eloFsi > 0 ? right.eloFsi : right.eloFide
  }

  if (leftRating !== rightRating) {
    return rightRating - leftRating
  }

  const titleDifference = titleStrength(right.titleCategory) - titleStrength(left.titleCategory)

  if (titleDifference !== 0) {
    return titleDifference
  }

  const nameDifference = compareNames(left, right)

  if (nameDifference !== 0) {
    return nameDifference
  }

  return compareText(left.id, right.id)
}

function rankWithComparator<T extends { id: string }>(
  items: readonly T[],
  comparator: (left: T, right: T) => number
): T[] {
  return [...items].sort((left, right) => {
    const compared = comparator(left, right)
    return compared !== 0 ? compared : compareText(left.id, right.id)
  })
}

export function rankPlayers(
  players: readonly PlayerSeed[],
  rule: RankingRule,
  randomSeed?: string
): RankedPlayer[] {
  assertUniqueIds(players, 'players')

  for (const player of players) {
    assertValidRating(player.eloFide, `eloFide for ${player.id}`)
    assertValidRating(player.eloFsi, `eloFsi for ${player.id}`)

    if (!isTitleCategory(player.titleCategory)) {
      throw new Error(`Unknown title category for ${player.id}: ${player.titleCategory}`)
    }
  }

  let ordered: readonly PlayerSeed[]

  if (rule === 'MANUAL') {
    ordered = players
  } else if (rule === 'RANDOM') {
    if (randomSeed === undefined || randomSeed.trim() === '') {
      throw new Error('RANDOM ranking requires a non-empty seed')
    }

    ordered = shuffleDeterministic(players, createSeededRandom(randomSeed))
  } else {
    ordered = rankWithComparator(players, (left, right) =>
      comparePlayerByRule(left, right, rule)
    )
  }

  return ordered.map((player, index) => ({
    ...player,
    tpn: index + 1
  }))
}

function compareTeamByRule(left: TeamSeed, right: TeamSeed, rule: RankingRule): number {
  if (rule !== 'RANDOM' && rule !== 'MANUAL') {
    if (left.averageElo !== right.averageElo) {
      return right.averageElo - left.averageElo
    }
  }

  const nameDifference = compareText(left.name.toLocaleLowerCase('en-US'), right.name.toLocaleLowerCase('en-US'))

  if (nameDifference !== 0) {
    return nameDifference
  }

  return compareText(left.id, right.id)
}

export function rankTeams(
  teams: readonly TeamSeed[],
  rule: RankingRule,
  randomSeed?: string
): RankedTeam[] {
  assertUniqueIds(teams, 'teams')

  for (const team of teams) {
    if (!Number.isFinite(team.averageElo) || team.averageElo < 0) {
      throw new RangeError(`averageElo for ${team.id} must be a non-negative finite number`)
    }
  }

  let ordered: readonly TeamSeed[]

  if (rule === 'MANUAL') {
    ordered = teams
  } else if (rule === 'RANDOM') {
    if (randomSeed === undefined || randomSeed.trim() === '') {
      throw new Error('RANDOM ranking requires a non-empty seed')
    }

    ordered = shuffleDeterministic(teams, createSeededRandom(randomSeed))
  } else {
    ordered = rankWithComparator(teams, (left, right) =>
      compareTeamByRule(left, right, rule)
    )
  }

  return ordered.map((team, index) => ({
    ...team,
    tpn: index + 1
  }))
}

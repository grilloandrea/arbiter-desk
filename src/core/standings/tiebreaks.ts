import type { LedgerEntry } from './ledger'
import type {
  EncounterRecord,
  StandingsConfig,
  TieBreakCode,
  TieBreakContribution,
  TieBreakValue
} from './types'
import { MATCH_SCALES } from './scoring'

export type TieBreakMap = Map<TieBreakCode, TieBreakValue>

function scaleFor(code: TieBreakCode): 1 | 2 | 4 {
  switch (code) {
    case 'SB':
      return 4
    case 'WIN':
    case 'BWG':
      return 1
    default:
      return 2
  }
}

function contribution(
  encounter: EncounterRecord,
  opponentScoreX2: number,
  ownPointsX2: number,
  weightedValue: number,
  counted: boolean
): TieBreakContribution {
  return {
    roundNumber: encounter.roundNumber,
    tableNumber: encounter.tableNumber,
    opponentId: encounter.opponentId,
    isVirtual: encounter.isVirtual,
    opponentScoreX2,
    ownPointsX2,
    weightedValue,
    counted
  }
}

function opponentScores(
  entry: LedgerEntry,
  scoreById: ReadonlyMap<string, number>
): readonly number[] {
  return entry.encounters.map((encounter) => {
    if (encounter.isVirtual) {
      return entry.scoreX2
    }

    if (encounter.opponentId === null) {
      return 0
    }

    return scoreById.get(encounter.opponentId) ?? 0
  })
}

function buchholzValue(
  entry: LedgerEntry,
  scoreById: ReadonlyMap<string, number>,
  cutOne: boolean
): TieBreakValue {
  const scores = opponentScores(entry, scoreById)
  const contributions = entry.encounters.map((encounter, index) =>
    contribution(encounter, scores[index], encounter.ownGamePointsX2, scores[index], true)
  )

  if (cutOne) {
    if (contributions.length === 0) {
      return {
        code: 'BH-C1',
        applicable: true,
        value: 0,
        scale: 2,
        contributions
      }
    }

    let lowestIndex = 0

    for (let index = 1; index < contributions.length; index += 1) {
      if (contributions[index].weightedValue < contributions[lowestIndex].weightedValue) {
        lowestIndex = index
      }
    }

    contributions[lowestIndex] = {
      ...contributions[lowestIndex],
      counted: false
    }
  }

  const value = contributions.reduce(
    (total, item) => (item.counted ? total + item.weightedValue : total),
    0
  )

  return {
    code: cutOne ? 'BH-C1' : 'BH',
    applicable: true,
    value,
    scale: 2,
    contributions
  }
}

function sonnebornBergerValue(
  entry: LedgerEntry,
  scoreById: ReadonlyMap<string, number>
): TieBreakValue {
  const scores = opponentScores(entry, scoreById)
  const contributions = entry.encounters.map((encounter, index) => {
    const opponentScoreX2 = scores[index]
    const weightedValue = opponentScoreX2 * encounter.ownGamePointsX2

    return contribution(
      encounter,
      opponentScoreX2,
      encounter.ownGamePointsX2,
      weightedValue,
      true
    )
  })

  const value = contributions.reduce((total, item) => total + item.weightedValue, 0)

  return {
    code: 'SB',
    applicable: true,
    value,
    scale: 4,
    contributions
  }
}

function gamePointsValue(entry: LedgerEntry, mode: StandingsConfig['mode']): TieBreakValue {
  if (mode === 'INDIVIDUAL') {
    return {
      code: 'GP',
      applicable: false,
      value: null,
      scale: 2,
      contributions: []
    }
  }

  const contributions = entry.encounters.map((encounter) =>
    contribution(
      encounter,
      0,
      encounter.ownGamePointsX2,
      encounter.ownGamePointsX2,
      true
    )
  )

  return {
    code: 'GP',
    applicable: true,
    value: entry.gamePointsX2,
    scale: 2,
    contributions
  }
}

function winValue(entry: LedgerEntry, config: StandingsConfig): TieBreakValue {
  const matchWinX2 = MATCH_SCALES[config.scoringMatch].winX2
  const contributions = entry.encounters.map((encounter) => {
    if (encounter.origin !== 'BOARD') {
      return contribution(encounter, 0, 0, 0, false)
    }

    if (config.mode === 'INDIVIDUAL') {
      const won = encounter.overTheBoardWins

      return contribution(
        encounter,
        0,
        won,
        won,
        won > 0
      )
    }

    const won =
      encounter.ownMatchPointsX2 === matchWinX2 && encounter.overTheBoardWins > 0

    return contribution(encounter, 0, won ? 1 : 0, won ? 1 : 0, won)
  })

  const value = contributions.reduce(
    (total, item) => (item.counted ? total + item.weightedValue : total),
    0
  )

  return {
    code: 'WIN',
    applicable: true,
    value,
    scale: 1,
    contributions
  }
}

function blackWinValue(entry: LedgerEntry): TieBreakValue {
  const contributions = entry.encounters.map((encounter) => {
    const won = encounter.blackWins

    return contribution(encounter, 0, won, won, won > 0)
  })

  const value = contributions.reduce((total, item) => total + item.weightedValue, 0)

  return {
    code: 'BWG',
    applicable: true,
    value,
    scale: 1,
    contributions
  }
}

function directEncounterPlaceholder(): TieBreakValue {
  return {
    code: 'DE',
    applicable: false,
    value: null,
    scale: 2,
    contributions: []
  }
}

/**
 * Computes every criterion that does not depend on the current tied group.
 * DE is filled in by the ranking pass because it is group-scoped.
 */
export function computeTieBreaks(
  entries: readonly LedgerEntry[],
  config: StandingsConfig
): Map<string, TieBreakMap> {
  const scoreById = new Map<string, number>(
    entries.map((entry) => [entry.participant.id, entry.scoreX2])
  )
  const result = new Map<string, TieBreakMap>()

  for (const entry of entries) {
    const values: TieBreakMap = new Map()
    values.set('BH-C1', buchholzValue(entry, scoreById, true))
    values.set('BH', buchholzValue(entry, scoreById, false))
    values.set('SB', sonnebornBergerValue(entry, scoreById))
    values.set('GP', gamePointsValue(entry, config.mode))
    values.set('DE', directEncounterPlaceholder())
    values.set('WIN', winValue(entry, config))
    values.set('BWG', blackWinValue(entry))
    result.set(entry.participant.id, values)
  }

  return result
}

function pairKey(first: string, second: string): string {
  return first < second ? `${first}\u0000${second}` : `${second}\u0000${first}`
}

/**
 * Builds the DE mini-standings for one tied group. Returns null when the
 * criterion is not applicable because at least one pair has not met.
 *
 * Only completed over-the-board encounters count as meetings. Byes, virtual
 * opponents and pending results do not create a direct encounter.
 */
export function computeDirectEncounter(
  group: readonly LedgerEntry[],
  mode: StandingsConfig['mode']
): Map<string, TieBreakValue> | null {
  if (group.length < 2) {
    return null
  }

  const ids = new Set(group.map((entry) => entry.participant.id))
  const met = new Set<string>()
  const pointsById = new Map<string, number>()
  const qualifyingById = new Map<string, EncounterRecord[]>()

  for (const id of ids) {
    pointsById.set(id, 0)
    qualifyingById.set(id, [])
  }

  for (const entry of group) {
    for (const encounter of entry.encounters) {
      if (encounter.isVirtual || encounter.origin === 'PENDING' || encounter.hasPendingBoards) {
        continue
      }

      if (encounter.opponentId === null || !ids.has(encounter.opponentId)) {
        continue
      }

      met.add(pairKey(entry.participant.id, encounter.opponentId))
      const points =
        mode === 'TEAM'
          ? encounter.ownMatchPointsX2 ?? 0
          : encounter.ownGamePointsX2
      pointsById.set(entry.participant.id, (pointsById.get(entry.participant.id) ?? 0) + points)
      qualifyingById.get(entry.participant.id)?.push(encounter)
    }
  }

  const expectedPairs = (group.length * (group.length - 1)) / 2

  if (met.size < expectedPairs) {
    return null
  }

  const values = new Map<string, TieBreakValue>()

  for (const entry of group) {
    const points = pointsById.get(entry.participant.id) ?? 0
    const encounters = qualifyingById.get(entry.participant.id) ?? []
    const contributions = encounters.map((encounter) => {
      const ownPoints =
        mode === 'TEAM'
          ? encounter.ownMatchPointsX2 ?? 0
          : encounter.ownGamePointsX2

      return contribution(encounter, 0, ownPoints, ownPoints, true)
    })

    values.set(entry.participant.id, {
      code: 'DE',
      applicable: true,
      value: points,
      scale: 2,
      contributions
    })
  }

  return values
}

export { scaleFor }

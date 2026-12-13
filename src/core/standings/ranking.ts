import type { EntityId } from '../types'
import type { LedgerEntry } from './ledger'
import type {
  RankingTraceGroup,
  RankingTraceStep,
  StandingRecord,
  StandingsConfig,
  TieBreakCode,
  TieBreakValue
} from './types'
import {
  computeDirectEncounter,
  scaleFor,
  type TieBreakMap
} from './tiebreaks'

type Group = readonly LedgerEntry[]

export interface RankedStandings {
  readonly rows: readonly StandingRecord[]
  readonly trace: readonly RankingTraceStep[]
}

function sortByScore(entries: readonly LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((left, right) => {
    if (left.scoreX2 !== right.scoreX2) {
      return right.scoreX2 - left.scoreX2
    }

    return left.participant.tpn - right.participant.tpn
  })
}

function groupByScore(entries: readonly LedgerEntry[]): Group[] {
  const groups: LedgerEntry[][] = []

  for (const entry of entries) {
    const last = groups[groups.length - 1]

    if (last !== undefined && last[0].scoreX2 === entry.scoreX2) {
      last.push(entry)
    } else {
      groups.push([entry])
    }
  }

  return groups
}

function partitionByValue(
  group: Group,
  values: ReadonlyMap<EntityId, number>
): Group[] {
  const buckets = new Map<number, LedgerEntry[]>()

  for (const entry of group) {
    const value = values.get(entry.participant.id) ?? 0
    const bucket = buckets.get(value)

    if (bucket === undefined) {
      buckets.set(value, [entry])
    } else {
      bucket.push(entry)
    }
  }

  return [...buckets.entries()]
    .sort((left, right) => right[0] - left[0])
    .map(([, bucket]) => bucket)
}

function snapshotGroups(
  groups: readonly Group[],
  code: 'SCORE' | TieBreakCode,
  tieBreaks: ReadonlyMap<EntityId, TieBreakMap>
): RankingTraceGroup[] {
  return groups.map((group) => {
    const first = group[0]
    const value = tieBreaks.get(first.participant.id)?.get(code as TieBreakCode)

    return {
      value: code === 'SCORE' ? first.scoreX2 : value?.value ?? null,
      scale: code === 'SCORE' ? 2 : scaleFor(code),
      memberIds: group.map((entry) => entry.participant.id)
    }
  })
}

function applyGlobalCriterion(
  group: Group,
  code: TieBreakCode,
  tieBreaks: ReadonlyMap<EntityId, TieBreakMap>
): Group[] {
  const values = new Map<EntityId, number>()

  for (const entry of group) {
    const value = tieBreaks.get(entry.participant.id)?.get(code)?.value

    if (value === null || value === undefined) {
      return [group]
    }

    values.set(entry.participant.id, value)
  }

  return partitionByValue(group, values)
}

/**
 * Applies the configured criteria in order, partitioning only the groups that
 * are still tied. A non-applicable criterion is skipped; it is never treated
 * as a zero value. The final display order inside an exhausted group is TPN,
 * which is not exposed as a tie-break.
 */
export function rankEntries(
  entries: readonly LedgerEntry[],
  config: StandingsConfig,
  tieBreaks: Map<EntityId, TieBreakMap>
): RankedStandings {
  const sorted = sortByScore(entries)
  let groups = groupByScore(sorted)
  const trace: RankingTraceStep[] = [
    {
      code: 'SCORE',
      applicable: true,
      appliedGroups: groups.length,
      skippedGroups: 0,
      groups: snapshotGroups(groups, 'SCORE', tieBreaks)
    }
  ]

  for (const code of config.tieBreaks) {
    if (code === 'GP' && config.mode === 'INDIVIDUAL') {
      const tiedGroups = groups.filter((group) => group.length > 1).length

      trace.push({
        code,
        applicable: false,
        appliedGroups: 0,
        skippedGroups: tiedGroups,
        groups: snapshotGroups(groups, code, tieBreaks)
      })
      continue
    }

    const nextGroups: Group[] = []
    let appliedGroups = 0
    let skippedGroups = 0

    for (const group of groups) {
      if (group.length < 2) {
        nextGroups.push(group)
        continue
      }

      if (code === 'DE') {
        const direct = computeDirectEncounter(group, config.mode)

        if (direct === null) {
          skippedGroups += 1
          nextGroups.push(group)
          continue
        }

        const values = new Map<EntityId, number>()

        for (const entry of group) {
          const value = direct.get(entry.participant.id)

          if (value === undefined) {
            continue
          }

          tieBreaks.get(entry.participant.id)?.set('DE', value)
          values.set(entry.participant.id, value.value ?? 0)
        }

        appliedGroups += 1
        nextGroups.push(...partitionByValue(group, values))
        continue
      }

      appliedGroups += 1
      nextGroups.push(...applyGlobalCriterion(group, code, tieBreaks))
    }

    groups = nextGroups
    trace.push({
      code,
      applicable: appliedGroups > 0,
      appliedGroups,
      skippedGroups,
      groups: snapshotGroups(groups, code, tieBreaks)
    })
  }

  const rows: StandingRecord[] = []
  let position = 0

  for (const group of groups) {
    const rank = position + 1
    const exAequo = group.length > 1

    for (const entry of group) {
      position += 1
      const values: TieBreakValue[] = config.tieBreaks.map((code) => {
        const value = tieBreaks.get(entry.participant.id)?.get(code)

        if (value === undefined) {
          throw new Error(`missing tie-break ${code} for ${entry.participant.id}`)
        }

        return value
      })

      rows.push({
        entityId: entry.participant.id,
        tpn: entry.participant.tpn,
        displayName: entry.participant.displayName ?? entry.participant.id,
        rank,
        position,
        exAequo,
        scoreX2: entry.scoreX2,
        matchPointsX2: entry.matchPointsX2,
        gamePointsX2: entry.gamePointsX2,
        byeCount: entry.byeCount,
        forfeitCount: entry.forfeitCount,
        overTheBoardWins: entry.overTheBoardWins,
        overTheBoardDraws: entry.overTheBoardDraws,
        overTheBoardLosses: entry.overTheBoardLosses,
        encounters: entry.encounters,
        tieBreaks: values
      })
    }
  }

  return { rows, trace }
}

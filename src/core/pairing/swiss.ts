import type {
  PairingError,
  PairingErrorCode,
  PairingInput,
  PairingOutcome,
  PairingPair,
  PairingParticipant,
  PairingWarning
} from '../types'
import { compareText } from '../utils/compare'
import {
  computeAvailability,
  createPairingByeAward,
  selectPairingBye
} from './availability'
import {
  assignFirstRoundColors,
  findBestColorAssignment,
  type ColorAssignment
} from './colors'
import {
  solveMinCostPerfectMatching,
  type MatchingEdge,
  type MatchingResult
} from './matching'
import { validatePairingInput } from './validation'

export const PAIRING_ENGINE_VERSION = '0.2.0'
export const PAIRING_RULESET = 'CUSTOM_WEIGHTED_SWISS_V1'

interface RankedEntry {
  readonly participant: PairingParticipant
  readonly groupIndex: number
  readonly half: 'S1' | 'S2'
}

interface PairRecord {
  readonly first: RankedEntry
  readonly second: RankedEntry
  readonly assignment: ColorAssignment
  readonly scoreGapX2: number
  readonly groupGap: number
  readonly doubleFloatPenalty: number
  readonly doubleFloatIds: readonly string[]
  readonly sameHalfPenalty: number
  readonly preferencePenalty: number
  readonly violationCount: number
  readonly tie: number
}

function failure(
  code: PairingErrorCode,
  message: string,
  input: PairingInput,
  participantIds: readonly string[],
  details: Readonly<Record<string, unknown>>
): PairingOutcome {
  const error: PairingError = {
    code,
    message,
    roundNumber: input.roundNumber,
    participantIds,
    details
  }

  return { ok: false, error }
}

function hasMet(first: PairingParticipant, second: PairingParticipant): boolean {
  return first.opponentIds.includes(second.id) || second.opponentIds.includes(first.id)
}

function rankEntries(participants: readonly PairingParticipant[]): RankedEntry[] {
  const ordered = [...participants].sort((left, right) => {
    if (left.scoreX2 !== right.scoreX2) {
      return right.scoreX2 - left.scoreX2
    }

    if (left.tpn !== right.tpn) {
      return left.tpn - right.tpn
    }

    return compareText(left.id, right.id)
  })

  const entries: RankedEntry[] = []
  const groupRanges: { start: number; end: number; score: number }[] = []

  for (let index = 0; index < ordered.length; index += 1) {
    const participant = ordered[index]

    if (participant === undefined) {
      throw new Error('Ranking produced an invalid participant')
    }

    const lastGroup = groupRanges[groupRanges.length - 1]

    if (lastGroup === undefined || lastGroup.score !== participant.scoreX2) {
      groupRanges.push({
        start: index,
        end: index,
        score: participant.scoreX2
      })
    } else {
      lastGroup.end = index
    }
  }

  for (
    let groupIndex = 0;
    groupIndex < groupRanges.length;
    groupIndex += 1
  ) {
    const group = groupRanges[groupIndex]

    if (group === undefined) {
      throw new Error('Ranking produced an invalid score group')
    }

    const groupSize = group.end - group.start + 1
    const split = Math.ceil(groupSize / 2)

    for (let index = group.start; index <= group.end; index += 1) {
      const participant = ordered[index]

      if (participant === undefined) {
        throw new Error('Ranking produced an invalid participant')
      }

      entries.push({
        participant,
        groupIndex,
        half: index - group.start < split ? 'S1' : 'S2'
      })
    }
  }

  return entries
}

function computeDoubleFloat(
  first: RankedEntry,
  second: RankedEntry
): { penalty: number; ids: readonly string[] } {
  if (first.participant.scoreX2 === second.participant.scoreX2) {
    return { penalty: 0, ids: [] }
  }

  const higher =
    first.participant.scoreX2 > second.participant.scoreX2 ? first : second
  const lower = higher === first ? second : first
  const ids: string[] = []
  let penalty = 0

  if (higher.participant.lastFloat === 'DOWN') {
    penalty += 1
    ids.push(higher.participant.id)
  }

  if (lower.participant.lastFloat === 'UP') {
    penalty += 1
    ids.push(lower.participant.id)
  }

  return { penalty, ids }
}

function encodeCost(
  record: PairRecord,
  groupCount: number,
  maxTpn: number,
  maxScoreGap: number,
  exceptionPass: boolean
): number | null {
  const maxGroupGap = Math.max(0, groupCount - 1)
  const maxFloat = 2
  const maxHalf = 1
  const maxTie = maxTpn * 2

  const quality =
    (((record.scoreGapX2 * (maxGroupGap + 1) + record.groupGap) * (maxFloat + 1) +
      record.doubleFloatPenalty) *
      (maxHalf + 1) +
      record.sameHalfPenalty)
  const normalCost = (quality * 7 + record.preferencePenalty) * (maxTie + 1) + record.tie

  if (!exceptionPass) {
    return Number.isSafeInteger(normalCost) ? normalCost : null
  }

  const maxQuality =
    (((maxScoreGap * (maxGroupGap + 1) + maxGroupGap) * (maxFloat + 1) + maxFloat) *
      (maxHalf + 1) +
      maxHalf)
  const maxNormalCost = (maxQuality * 7 + 6) * (maxTie + 1) + maxTie
  const exceptionBucket = maxNormalCost + 1
  const cost = record.violationCount * exceptionBucket + normalCost

  return Number.isSafeInteger(cost) ? cost : null
}

function matchingFailureDetails(
  result: MatchingResult,
  entries: readonly RankedEntry[]
): Readonly<Record<string, unknown>> {
  if (result.ok) {
    return {}
  }

  const unmatchedIds = result.unmatchedVertices
    .map((vertex) => entries[vertex]?.participant.id)
    .filter((id): id is string => id !== undefined)

  return {
    matchingReason: result.reason,
    unmatchedEntityIds: unmatchedIds
  }
}

function buildRecord(
  first: RankedEntry,
  second: RankedEntry
): PairRecord {
  const assignment = findBestColorAssignment(first.participant, second.participant)
  const scoreGapX2 = Math.abs(first.participant.scoreX2 - second.participant.scoreX2)
  const groupGap = Math.abs(first.groupIndex - second.groupIndex)
  const doubleFloat = computeDoubleFloat(first, second)

  return {
    first,
    second,
    assignment,
    scoreGapX2,
    groupGap,
    doubleFloatPenalty: doubleFloat.penalty,
    doubleFloatIds: doubleFloat.ids,
    sameHalfPenalty: groupGap === 0 && first.half === second.half ? 1 : 0,
    preferencePenalty: assignment.preferencePenalty,
    violationCount: assignment.hardViolationCount,
    tie: first.participant.tpn + second.participant.tpn
  }
}

function pairWarnings(record: PairRecord, lastRoundException: boolean): PairingWarning[] {
  const warnings: PairingWarning[] = []

  if (record.violationCount > 0 && lastRoundException) {
    warnings.push({
      code: 'COLOR_EXCEPTION',
      severity: 'WARNING',
      message: 'Last-round colour exception was required for this pairing',
      entityIds: [record.first.participant.id, record.second.participant.id]
    })
  }

  if (record.doubleFloatPenalty > 0) {
    warnings.push({
      code: 'DOUBLE_FLOAT',
      severity: 'WARNING',
      message: 'A participant floats in the same direction for two consecutive rounds',
      entityIds: record.doubleFloatIds
    })
  }

  return warnings
}

function sortPairRecords(records: readonly PairRecord[]): PairRecord[] {
  return [...records].sort((left, right) => {
    const leftScore = left.first.participant.scoreX2 + left.second.participant.scoreX2
    const rightScore = right.first.participant.scoreX2 + right.second.participant.scoreX2

    if (leftScore !== rightScore) {
      return rightScore - leftScore
    }

    const leftMinTpn = Math.min(left.first.participant.tpn, left.second.participant.tpn)
    const rightMinTpn = Math.min(right.first.participant.tpn, right.second.participant.tpn)

    if (leftMinTpn !== rightMinTpn) {
      return leftMinTpn - rightMinTpn
    }

    return compareText(left.assignment.whiteEntityId, right.assignment.whiteEntityId)
  })
}

function toPairingPairs(records: readonly PairRecord[], lastRoundException: boolean): PairingPair[] {
  return sortPairRecords(records).map((record, index) => ({
    tableNumber: index + 1,
    whiteEntityId: record.assignment.whiteEntityId,
    blackEntityId: record.assignment.blackEntityId,
    scoreGapX2: record.scoreGapX2,
    groupGap: record.groupGap,
    colorPenalty: record.preferencePenalty,
    warnings: pairWarnings(record, lastRoundException)
  }))
}

function pairFirstRound(
  participants: readonly PairingParticipant[],
  input: PairingInput
): PairingOutcome {
  const ordered = [...participants].sort((left, right) => {
    if (left.tpn !== right.tpn) {
      return left.tpn - right.tpn
    }

    return compareText(left.id, right.id)
  })

  const split = ordered.length / 2
  const firstHalf = ordered.slice(0, split)
  const secondHalf = ordered.slice(split)
  const pairs: PairingPair[] = []

  if (ordered.length % 2 !== 0) {
    return failure(
      'MATCHING_FAILED',
      'First-round pairing requires an even participant count after bye selection',
      input,
      participants.map((participant) => participant.id),
      {}
    )
  }

  for (let index = 0; index < firstHalf.length; index += 1) {
    const higher = firstHalf[index]
    const lower = secondHalf[index]

    if (higher === undefined || lower === undefined) {
      return failure(
        'MATCHING_FAILED',
        'First-round split produced an incomplete pair',
        input,
        participants.map((participant) => participant.id),
        {}
      )
    }

    const assignment = assignFirstRoundColors(
      higher,
      lower,
      index + 1,
      input.config.initialColor
    )

    pairs.push({
      tableNumber: index + 1,
      whiteEntityId: assignment.whiteEntityId,
      blackEntityId: assignment.blackEntityId,
      scoreGapX2: Math.abs(higher.scoreX2 - lower.scoreX2),
      groupGap: 0,
      colorPenalty: 0,
      warnings: []
    })
  }

  return {
    ok: true,
    result: {
      roundNumber: input.roundNumber,
      pairs,
      pairingBye: null,
      requestedByes: [],
      warnings: [],
      engineVersion: PAIRING_ENGINE_VERSION
    }
  }
}

function pairWeightedRound(
  participants: readonly PairingParticipant[],
  input: PairingInput
): PairingOutcome {
  const entries = rankEntries(participants)
  const groupCount = entries.reduce(
    (count, entry) => Math.max(count, entry.groupIndex + 1),
    0
  )
  const maxTpn = entries.reduce(
    (max, entry) => Math.max(max, entry.participant.tpn),
    0
  )
  const scoreRange = entries.reduce(
    (range, entry) => ({
      min: Math.min(range.min, entry.participant.scoreX2),
      max: Math.max(range.max, entry.participant.scoreX2)
    }),
    { min: Number.POSITIVE_INFINITY, max: 0 }
  )
  const maxScoreGap = scoreRange.max - scoreRange.min
  const sortedByTpn = [...entries].sort((left, right) => {
    if (left.participant.tpn !== right.participant.tpn) {
      return left.participant.tpn - right.participant.tpn
    }

    return compareText(left.participant.id, right.participant.id)
  })
  const vertexById = new Map(
    sortedByTpn.map((entry, index) => [entry.participant.id, index])
  )

  const allRecords: PairRecord[] = []
  const legalEdges: MatchingEdge[] = []
  const exceptionEdges: MatchingEdge[] = []
  const exceptionsAllowed =
    input.roundNumber === input.config.totalRounds &&
    input.config.allowLastRoundColorExceptions !== false
  let rematchBlocked = 0
  let colorBlocked = 0

  for (let firstIndex = 0; firstIndex < entries.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < entries.length; secondIndex += 1) {
      const first = entries[firstIndex]
      const second = entries[secondIndex]

      if (first === undefined || second === undefined) {
        throw new Error('Pair generation encountered an invalid entry')
      }

      if (hasMet(first.participant, second.participant)) {
        rematchBlocked += 1
        continue
      }

      const record = buildRecord(first, second)
      allRecords.push(record)

      const firstVertex = vertexById.get(first.participant.id)
      const secondVertex = vertexById.get(second.participant.id)

      if (firstVertex === undefined || secondVertex === undefined) {
        throw new Error('Pair generation lost a participant vertex')
      }

      const a = Math.min(firstVertex, secondVertex)
      const b = Math.max(firstVertex, secondVertex)

      if (exceptionsAllowed) {
        const exceptionCost = encodeCost(record, groupCount, maxTpn, maxScoreGap, true)

        if (exceptionCost === null) {
          return failure(
            'COST_OVERFLOW',
            'Pairing costs exceed the safe integer range',
            input,
            participants.map((participant) => participant.id),
            { groupCount, maxTpn }
          )
        }

        exceptionEdges.push({ a, b, cost: exceptionCost })
      }

      if (record.assignment.valid) {
        const legalCost = encodeCost(record, groupCount, maxTpn, maxScoreGap, false)

        if (legalCost === null) {
          return failure(
            'COST_OVERFLOW',
            'Pairing costs exceed the safe integer range',
            input,
            participants.map((participant) => participant.id),
            { groupCount, maxTpn }
          )
        }

        legalEdges.push({ a, b, cost: legalCost })
      } else {
        colorBlocked += 1
      }
    }
  }

  const legalResult = solveMinCostPerfectMatching(participants.length, legalEdges)

  if (legalResult.ok) {
    const records = resolveMatchedRecords(legalResult.pairs, allRecords, sortedByTpn)
    const pairs = toPairingPairs(records, false)

    return {
      ok: true,
      result: {
        roundNumber: input.roundNumber,
        pairs,
        pairingBye: null,
        requestedByes: [],
        warnings: pairs.flatMap((pair) => pair.warnings),
        engineVersion: PAIRING_ENGINE_VERSION
      }
    }
  }

  if (!exceptionsAllowed) {
    return failure(
      'NO_VALID_PAIRING',
      'No complete pairing satisfies the rematch and colour constraints',
      input,
      participants.map((participant) => participant.id),
      {
        ...matchingFailureDetails(legalResult, sortedByTpn),
        rematchBlocked,
        colorBlocked,
        exceptionPassAttempted: false
      }
    )
  }

  const exceptionResult = solveMinCostPerfectMatching(participants.length, exceptionEdges)

  if (!exceptionResult.ok) {
    return failure(
      'NO_VALID_PAIRING',
      'No complete pairing can be produced even with last-round colour exceptions',
      input,
      participants.map((participant) => participant.id),
      {
        ...matchingFailureDetails(exceptionResult, sortedByTpn),
        rematchBlocked,
        colorBlocked,
        exceptionPassAttempted: true
      }
    )
  }

  const records = resolveMatchedRecords(
    exceptionResult.pairs,
    allRecords,
    sortedByTpn
  )
  const pairs = toPairingPairs(records, true)

  return {
    ok: true,
    result: {
      roundNumber: input.roundNumber,
      pairs,
      pairingBye: null,
      requestedByes: [],
      warnings: pairs.flatMap((pair) => pair.warnings),
      engineVersion: PAIRING_ENGINE_VERSION
    }
  }
}

function resolveMatchedRecords(
  matchedPairs: readonly { a: number; b: number }[],
  records: readonly PairRecord[],
  entries: readonly RankedEntry[]
): PairRecord[] {
  const recordByIds = new Map<string, PairRecord>()

  for (const record of records) {
    recordByIds.set(
      pairKey(record.first.participant.id, record.second.participant.id),
      record
    )
  }

  const resolved: PairRecord[] = []

  for (const pair of matchedPairs) {
    const first = entries[pair.a]
    const second = entries[pair.b]

    if (first === undefined || second === undefined) {
      throw new Error('Matching returned an unknown participant')
    }

    const record = recordByIds.get(
      pairKey(first.participant.id, second.participant.id)
    )

    if (record === undefined) {
      throw new Error('Matching returned a pair without a cost record')
    }

    resolved.push(record)
  }

  if (resolved.length * 2 !== entries.length) {
    throw new Error('Matching did not pair every participant')
  }

  return resolved
}

function pairKey(firstId: string, secondId: string): string {
  return firstId < secondId ? `${firstId}\u0000${secondId}` : `${secondId}\u0000${firstId}`
}

/**
 * Pairs one round. The function is pure: it performs no I/O and does not depend
 * on Electron, SQLite, wall-clock time or Math.random().
 */
export function pairRound(input: PairingInput): PairingOutcome {
  const validationError = validatePairingInput(input)

  if (validationError !== null) {
    return { ok: false, error: validationError }
  }

  const availability = computeAvailability(
    input.participants,
    input.roundNumber,
    input.config
  )

  let pool = [...availability.active]
  let pairingBye = null as ReturnType<typeof createPairingByeAward> | null

  if (pool.length % 2 === 1) {
    const byeCandidate = selectPairingBye(pool)

    if (byeCandidate === null) {
      return failure(
        'BYE_ELIGIBILITY_EXHAUSTED',
        'The active pool is odd but no participant is eligible for the pairing bye',
        input,
        pool.map((participant) => participant.id),
        {
          activeCount: pool.length,
          hadPairingBye: pool.filter((participant) => participant.hasPairingBye).length,
          hadForfeitWin: pool.filter((participant) => participant.hasForfeitWin).length
        }
      )
    }

    pairingBye = createPairingByeAward(byeCandidate, input.config)
    pool = pool.filter((participant) => participant.id !== byeCandidate.id)
  }

  if (pool.length === 0) {
    return {
      ok: true,
      result: {
        roundNumber: input.roundNumber,
        pairs: [],
        pairingBye,
        requestedByes: availability.requestedByes,
        warnings: [],
        engineVersion: PAIRING_ENGINE_VERSION
      }
    }
  }

  const roundOutcome =
    input.roundNumber === 1
      ? pairFirstRound(pool, input)
      : pairWeightedRound(pool, input)

  if (!roundOutcome.ok) {
    return roundOutcome
  }

  const warnings = [...roundOutcome.result.warnings]

  if (pairingBye !== null) {
    warnings.unshift({
      code: 'PAIRING_BYE_ASSIGNED',
      severity: 'INFO',
      message: 'Pairing-allocated bye assigned to the lowest eligible score',
      entityIds: [pairingBye.entityId]
    })
  }

  return {
    ok: true,
    result: {
      ...roundOutcome.result,
      pairingBye,
      requestedByes: availability.requestedByes,
      warnings,
      engineVersion: PAIRING_ENGINE_VERSION
    }
  }
}

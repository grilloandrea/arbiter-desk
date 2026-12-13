import type {
  BergerPair,
  BergerParticipant,
  BergerRound,
  BergerSchedule,
  EntityId
} from '../types'
import { compareText } from '../utils/compare'

interface SlotParticipant {
  readonly id: EntityId | null
  readonly tpn: number | null
}

function validateParticipants(participants: readonly BergerParticipant[]): void {
  const ids = new Set<string>()
  const tpns = new Set<number>()

  for (const participant of participants) {
    if (participant.id.trim() === '') {
      throw new Error('Berger participant id must not be empty')
    }

    if (!Number.isInteger(participant.tpn) || participant.tpn < 1) {
      throw new Error(`Invalid TPN for ${participant.id}`)
    }

    if (ids.has(participant.id)) {
      throw new Error(`Duplicate Berger participant id: ${participant.id}`)
    }

    if (tpns.has(participant.tpn)) {
      throw new Error(`Duplicate Berger TPN: ${participant.tpn}`)
    }

    ids.add(participant.id)
    tpns.add(participant.tpn)
  }
}

function buildCycle(slots: readonly SlotParticipant[], rounds: number): BergerRound[] {
  const result: BergerRound[] = []
  const fixed = slots[slots.length - 1]

  if (fixed === undefined) {
    return result
  }

  const rotating = slots.slice(0, -1)
  const rotatingCount = rotating.length

  for (let roundIndex = 0; roundIndex < rounds; roundIndex += 1) {
    const opponentIndex = (roundIndex * (rotatingCount + 1) / 2) % rotatingCount
    const start = Math.floor(opponentIndex)

    const order: SlotParticipant[] = []

    for (let offset = 0; offset < rotatingCount; offset += 1) {
      const slot = rotating[(start + offset) % rotatingCount]

      if (slot === undefined) {
        throw new Error('Berger rotation produced an invalid slot')
      }

      order.push(slot)
    }

    const pairs: BergerPair[] = []
    const fixedPair = order[0]

    if (fixedPair === undefined) {
      throw new Error('Berger rotation produced an empty round')
    }

    let byeEntityId: EntityId | null = null

    const fixedIsWhite = roundIndex % 2 === 1

    if (fixed.id === null) {
      byeEntityId = fixedPair.id
    } else if (fixedPair.id === null) {
      throw new Error('Berger rotation placed the dummy in the rotating group')
    } else {
      pairs.push({
        tableNumber: 1,
        whiteEntityId: fixedIsWhite ? fixed.id : fixedPair.id,
        blackEntityId: fixedIsWhite ? fixedPair.id : fixed.id
      })
    }

    for (let index = 1; index < order.length / 2; index += 1) {
      const first = order[index]
      const second = order[order.length - index]

      if (first === undefined || second === undefined) {
        throw new Error('Berger rotation produced an invalid pair')
      }

      if (first.id === null || second.id === null) {
        throw new Error('Berger rotation placed the dummy in a regular pair')
      }

      pairs.push({
        tableNumber: pairs.length + 1,
        whiteEntityId: first.id,
        blackEntityId: second.id
      })
    }

    result.push({
      roundNumber: roundIndex + 1,
      pairs,
      byeEntityId,
      byePointsX2: 0
    })
  }

  return result
}

function reverseColors(round: BergerRound): BergerRound {
  return {
    ...round,
    pairs: round.pairs.map((pair) => ({
      ...pair,
      whiteEntityId: pair.blackEntityId,
      blackEntityId: pair.whiteEntityId
    }))
  }
}

/**
 * Deterministic Berger schedule. The highest slot is fixed and the others
 * rotate by m/2 positions per round, which reproduces the official FIDE tables
 * for 3/4, 5/6, 7/8 and larger fields without hard-coded tables.
 */
export function generateBergerSchedule(
  participants: readonly BergerParticipant[],
  cycles: 1 | 2 = 1
): BergerSchedule {
  if (cycles !== 1 && cycles !== 2) {
    throw new RangeError('cycles must be 1 or 2')
  }

  validateParticipants(participants)

  const sorted = [...participants].sort((left, right) => {
    if (left.tpn !== right.tpn) {
      return left.tpn - right.tpn
    }

    return compareText(left.id, right.id)
  })

  if (sorted.length === 0) {
    return {
      rounds: [],
      cycles,
      participantCount: 0,
      hasDummy: false
    }
  }

  const hasDummy = sorted.length % 2 === 1
  const slotCount = hasDummy ? sorted.length + 1 : sorted.length
  const slots: SlotParticipant[] = sorted.map((participant) => ({
    id: participant.id,
    tpn: participant.tpn
  }))

  if (hasDummy) {
    slots.push({ id: null, tpn: null })
  }

  const firstCycle = buildCycle(slots, slotCount - 1)

  if (cycles === 2 && firstCycle.length >= 2) {
    const lastIndex = firstCycle.length - 1
    const penultimate = firstCycle[lastIndex - 1]
    const last = firstCycle[lastIndex]

    if (penultimate === undefined || last === undefined) {
      throw new Error('Unable to swap the final two Berger rounds')
    }

    firstCycle[lastIndex - 1] = { ...last, roundNumber: lastIndex }
    firstCycle[lastIndex] = { ...penultimate, roundNumber: lastIndex + 1 }
  }

  const rounds: BergerRound[] = firstCycle.map((round, index) => ({
    ...round,
    roundNumber: index + 1
  }))

  if (cycles === 2) {
    for (const round of firstCycle) {
      rounds.push({
        ...reverseColors(round),
        roundNumber: rounds.length + 1
      })
    }
  }

  return {
    rounds,
    cycles,
    participantCount: sorted.length,
    hasDummy
  }
}

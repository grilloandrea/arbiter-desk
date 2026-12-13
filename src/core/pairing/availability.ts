import type {
  PairingByeAward,
  PairingConfig,
  PairingParticipant,
  RequestedByeAward
} from '../types'
import { compareText } from '../utils/compare'

export interface AvailabilityResult {
  readonly active: readonly PairingParticipant[]
  readonly requestedByes: readonly RequestedByeAward[]
}

function requestedByePointsX2(byePointsMode: 0 | 0.5): number {
  return byePointsMode === 0.5 ? 1 : 0
}

/**
 * Computes the active pool and synthetic requested byes. Late-entry byes are
 * emitted only when the participant first becomes eligible (entryRound equals
 * the current round), because earlier rounds must already be persisted.
 */
export function computeAvailability(
  participants: readonly PairingParticipant[],
  roundNumber: number,
  config: PairingConfig
): AvailabilityResult {
  const active: PairingParticipant[] = []
  const requestedByes: RequestedByeAward[] = []

  for (const participant of participants) {
    if (participant.entryRound > roundNumber) {
      continue
    }

    if (!participant.isActive || participant.isWithdrawn) {
      continue
    }

    if (participant.entryRound > 1 && participant.entryRound === roundNumber) {
      for (let previousRound = 1; previousRound < participant.entryRound; previousRound += 1) {
        requestedByes.push({
          entityId: participant.id,
          roundNumber: previousRound,
          reason: 'LATE_ENTRY',
          pointsX2: 0,
          boardPointsX2: 0
        })
      }
    }

    if (participant.pausedRounds.includes(roundNumber)) {
      requestedByes.push({
        entityId: participant.id,
        roundNumber,
        reason: 'PAUSED',
        pointsX2: requestedByePointsX2(config.byePointsMode),
        boardPointsX2: 0
      })
      continue
    }

    active.push(participant)
  }

  active.sort((left, right) => {
    if (left.tpn !== right.tpn) {
      return left.tpn - right.tpn
    }

    return compareText(left.id, right.id)
  })

  requestedByes.sort((left, right) => {
    if (left.roundNumber !== right.roundNumber) {
      return left.roundNumber - right.roundNumber
    }

    return compareText(left.entityId, right.entityId)
  })

  return { active, requestedByes }
}

/**
 * Selects the pairing-allocated bye before matching. Only participants that
 * have never received a pairing bye or a forfeit win are eligible.
 */
export function selectPairingBye(
  activeParticipants: readonly PairingParticipant[]
): PairingParticipant | null {
  const eligible = activeParticipants.filter(
    (participant) => !participant.hasPairingBye && !participant.hasForfeitWin
  )

  eligible.sort((left, right) => {
    if (left.scoreX2 !== right.scoreX2) {
      return left.scoreX2 - right.scoreX2
    }

    if (left.tpn !== right.tpn) {
      return right.tpn - left.tpn
    }

    return compareText(left.id, right.id)
  })

  return eligible[0] ?? null
}

export function createPairingByeAward(
  participant: PairingParticipant,
  config: PairingConfig
): PairingByeAward {
  if (config.mode === 'TEAM') {
    const boards = config.boardsPerTeam

    if (boards === undefined) {
      throw new Error('boardsPerTeam is required in team mode')
    }

    return {
      entityId: participant.id,
      pointsX2: 4,
      boardPointsX2: boards
    }
  }

  return {
    entityId: participant.id,
    pointsX2: 2,
    boardPointsX2: 2
  }
}

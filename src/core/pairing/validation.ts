import type { PairingError, PairingInput } from '../types'

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1
}

function isNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0
}

export function validatePairingInput(input: PairingInput): PairingError | null {
  const { config, participants, roundNumber } = input
  const participantIds = participants.map((participant) => participant.id)

  if (!isPositiveInteger(roundNumber) || roundNumber > config.totalRounds) {
    return {
      code: 'INVALID_INPUT',
      message: 'roundNumber must be between 1 and totalRounds',
      roundNumber,
      participantIds,
      details: { totalRounds: config.totalRounds }
    }
  }

  if (!isPositiveInteger(config.totalRounds)) {
    return {
      code: 'INVALID_INPUT',
      message: 'totalRounds must be a positive integer',
      roundNumber,
      participantIds,
      details: {}
    }
  }

  if (config.mode !== 'INDIVIDUAL' && config.mode !== 'TEAM') {
    return {
      code: 'INVALID_INPUT',
      message: 'mode must be INDIVIDUAL or TEAM',
      roundNumber,
      participantIds,
      details: { mode: config.mode }
    }
  }

  if (config.initialColor !== 'W' && config.initialColor !== 'B') {
    return {
      code: 'INVALID_INPUT',
      message: 'initialColor must be W or B',
      roundNumber,
      participantIds,
      details: { initialColor: config.initialColor }
    }
  }

  if (config.byePointsMode !== 0 && config.byePointsMode !== 0.5) {
    return {
      code: 'INVALID_INPUT',
      message: 'byePointsMode must be 0 or 0.5',
      roundNumber,
      participantIds,
      details: { byePointsMode: config.byePointsMode }
    }
  }

  if (
    config.allowLastRoundColorExceptions !== undefined &&
    typeof config.allowLastRoundColorExceptions !== 'boolean'
  ) {
    return {
      code: 'INVALID_INPUT',
      message: 'allowLastRoundColorExceptions must be a boolean when provided',
      roundNumber,
      participantIds,
      details: {}
    }
  }

  if (
    config.mode === 'TEAM' &&
    (config.boardsPerTeam === undefined || !isPositiveInteger(config.boardsPerTeam))
  ) {
    return {
      code: 'INVALID_INPUT',
      message: 'boardsPerTeam must be a positive integer in team mode',
      roundNumber,
      participantIds,
      details: { boardsPerTeam: config.boardsPerTeam }
    }
  }

  const ids = new Set<string>()
  const tpns = new Set<number>()

  for (const participant of participants) {
    if (participant.id.trim() === '') {
      return {
        code: 'INVALID_INPUT',
        message: 'participant id must not be empty',
        roundNumber,
        participantIds,
        details: {}
      }
    }

    if (ids.has(participant.id)) {
      return {
        code: 'INVALID_INPUT',
        message: `duplicate participant id: ${participant.id}`,
        roundNumber,
        participantIds,
        details: { participantId: participant.id }
      }
    }

    ids.add(participant.id)

    if (!isPositiveInteger(participant.tpn)) {
      return {
        code: 'INVALID_INPUT',
        message: 'participant tpn must be a positive integer',
        roundNumber,
        participantIds,
        details: { participantId: participant.id, tpn: participant.tpn }
      }
    }

    if (tpns.has(participant.tpn)) {
      return {
        code: 'INVALID_INPUT',
        message: `duplicate tpn: ${participant.tpn}`,
        roundNumber,
        participantIds,
        details: { participantId: participant.id, tpn: participant.tpn }
      }
    }

    tpns.add(participant.tpn)

    if (!isNonNegativeInteger(participant.scoreX2)) {
      return {
        code: 'INVALID_INPUT',
        message: 'scoreX2 must be a non-negative integer',
        roundNumber,
        participantIds,
        details: { participantId: participant.id, scoreX2: participant.scoreX2 }
      }
    }

    if (!isPositiveInteger(participant.entryRound)) {
      return {
        code: 'INVALID_INPUT',
        message: 'entryRound must be a positive integer',
        roundNumber,
        participantIds,
        details: { participantId: participant.id, entryRound: participant.entryRound }
      }
    }

    if (
      participant.lastFloat !== 'UP' &&
      participant.lastFloat !== 'DOWN' &&
      participant.lastFloat !== 'NONE'
    ) {
      return {
        code: 'INVALID_INPUT',
        message: 'lastFloat must be UP, DOWN or NONE',
        roundNumber,
        participantIds,
        details: { participantId: participant.id, lastFloat: participant.lastFloat }
      }
    }

    if (
      typeof participant.isActive !== 'boolean' ||
      typeof participant.isWithdrawn !== 'boolean' ||
      typeof participant.hasPairingBye !== 'boolean' ||
      typeof participant.hasForfeitWin !== 'boolean'
    ) {
      return {
        code: 'INVALID_INPUT',
        message: 'participant flags must be booleans',
        roundNumber,
        participantIds,
        details: { participantId: participant.id }
      }
    }

    for (const color of participant.colorHistory) {
      if (color !== 'W' && color !== 'B') {
        return {
          code: 'INVALID_INPUT',
          message: 'colorHistory may contain only W or B',
          roundNumber,
          participantIds,
          details: { participantId: participant.id }
        }
      }
    }

    for (const pausedRound of participant.pausedRounds) {
      if (!isPositiveInteger(pausedRound)) {
        return {
          code: 'INVALID_INPUT',
          message: 'pausedRounds must contain positive integers',
          roundNumber,
          participantIds,
          details: { participantId: participant.id, pausedRound }
        }
      }
    }

    if (participant.opponentIds.includes(participant.id)) {
      return {
        code: 'INVALID_INPUT',
        message: 'a participant cannot have played against itself',
        roundNumber,
        participantIds,
        details: { participantId: participant.id }
      }
    }
  }

  return null
}

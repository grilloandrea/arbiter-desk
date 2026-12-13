import type {
  PairingConfig,
  PairingInput,
  PairingParticipant
} from '../../src/core/types'

export function participant(
  overrides: Partial<PairingParticipant> & Pick<PairingParticipant, 'id' | 'tpn'>
): PairingParticipant {
  return {
    scoreX2: 0,
    colorHistory: [],
    opponentIds: [],
    lastFloat: 'NONE',
    hasPairingBye: false,
    hasForfeitWin: false,
    isActive: true,
    isWithdrawn: false,
    pausedRounds: [],
    entryRound: 1,
    ...overrides
  }
}

export function pairingConfig(
  overrides: Partial<PairingConfig> = {}
): PairingConfig {
  return {
    mode: 'INDIVIDUAL',
    totalRounds: 5,
    byePointsMode: 0,
    initialColor: 'W',
    allowLastRoundColorExceptions: true,
    ...overrides
  }
}

export function pairingInput(
  participants: readonly PairingParticipant[],
  overrides: Partial<PairingInput> = {}
): PairingInput {
  return {
    roundNumber: 2,
    config: pairingConfig(),
    participants,
    ...overrides
  }
}

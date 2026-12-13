import type {
  DraftParticipant,
  DraftPairing,
  DraftValidationInput,
  DraftValidationOutcome,
  RoundMatchByeType
} from './types'

const BYE_TYPES: readonly RoundMatchByeType[] = [
  'NONE',
  'PAIRING_BYE',
  'REQUESTED_BYE',
  'FORFEIT',
  'SCHEDULED_BYE'
]

function fail(
  code: Extract<DraftValidationOutcome, { ok: false }>['code'],
  message: string,
  entityIds: readonly string[] = []
): DraftValidationOutcome {
  return { ok: false, code, message, entityIds }
}

function isBye(byeType: RoundMatchByeType): boolean {
  return byeType === 'PAIRING_BYE' || byeType === 'REQUESTED_BYE' || byeType === 'SCHEDULED_BYE'
}

/**
 * Structural validation for a manually edited draft. Only corruption blocks the
 * save: duplicate participants, missing opponents, unknown or unavailable
 * entities and wrong bye shapes. Tactical issues such as a rematch or a colour
 * violation are warnings produced by `analyzeRound`, never blockers.
 */
export function validateDraftPairings(
  input: DraftValidationInput
): DraftValidationOutcome {
  if (input.pairings.length === 0) {
    return fail('EMPTY_PAIRINGS', 'A draft round needs at least one table')
  }

  const participants = new Map<string, DraftParticipant>(
    input.participants.map((participant) => [participant.id, participant])
  )
  const tables = new Set<number>()
  const entities = new Set<string>()

  for (const pairing of input.pairings) {
    if (!Number.isInteger(pairing.tableNumber) || pairing.tableNumber < 1) {
      return fail('INVALID_TABLE', 'Every table needs a positive integer number')
    }

    if (tables.has(pairing.tableNumber)) {
      return fail('DUPLICATE_TABLE', `Table ${pairing.tableNumber} appears twice`)
    }

    tables.add(pairing.tableNumber)

    if (!BYE_TYPES.includes(pairing.byeType)) {
      return fail('INVALID_BYE', `Unknown bye type: ${String(pairing.byeType)}`)
    }

    const white = participants.get(pairing.whiteEntityId)

    if (white === undefined) {
      return fail('UNKNOWN_ENTITY', 'White entity is not part of this tournament', [
        pairing.whiteEntityId
      ])
    }

    if (isBye(pairing.byeType) && pairing.blackEntityId !== null) {
      return fail(
        'INVALID_BYE',
        `Table ${pairing.tableNumber}: a bye cannot have an opponent`,
        [pairing.whiteEntityId]
      )
    }

    if (pairing.byeType === 'FORFEIT' && pairing.blackEntityId !== null) {
      return fail(
        'INVALID_BYE',
        `Table ${pairing.tableNumber}: record a two-sided forfeit after publication`,
        [pairing.whiteEntityId]
      )
    }

    if (pairing.byeType === 'NONE' && pairing.blackEntityId === null) {
      return fail(
        'MISSING_OPPONENT',
        `Table ${pairing.tableNumber}: a played match needs an opponent`,
        [pairing.whiteEntityId]
      )
    }

    if (pairing.blackEntityId === pairing.whiteEntityId) {
      return fail(
        'SELF_PAIRING',
        `Table ${pairing.tableNumber}: an entity cannot play itself`,
        [pairing.whiteEntityId]
      )
    }

    if (input.pairingSystem === 'ROUND_ROBIN' && pairing.byeType === 'PAIRING_BYE') {
      return fail(
        'INVALID_BYE',
        'A round robin uses SCHEDULED_BYE, not PAIRING_BYE',
        [pairing.whiteEntityId]
      )
    }

    if (input.pairingSystem === 'SWISS' && pairing.byeType === 'SCHEDULED_BYE') {
      return fail(
        'INVALID_BYE',
        'A Swiss tournament uses PAIRING_BYE, not SCHEDULED_BYE',
        [pairing.whiteEntityId]
      )
    }

    const whitePaused = white.pausedRounds.includes(input.roundNumber)

    if (!white.isActive || white.isWithdrawn) {
      return fail(
        'UNAVAILABLE_ENTITY',
        `Table ${pairing.tableNumber}: the white entity is inactive or withdrawn`,
        [white.id]
      )
    }

    if (whitePaused && pairing.byeType !== 'REQUESTED_BYE') {
      return fail(
        'PAUSED_ENTITY_PAIRED',
        `Table ${pairing.tableNumber}: a paused entity can only receive a requested bye`,
        [white.id]
      )
    }

    if (entities.has(white.id)) {
      return fail('DUPLICATE_ENTITY', 'A participant appears more than once in the draft', [
        white.id
      ])
    }

    entities.add(white.id)

    if (pairing.blackEntityId !== null) {
      const black = participants.get(pairing.blackEntityId)

      if (black === undefined) {
        return fail('UNKNOWN_ENTITY', 'Black entity is not part of this tournament', [
          pairing.blackEntityId
        ])
      }

      if (!black.isActive || black.isWithdrawn) {
        return fail(
          'UNAVAILABLE_ENTITY',
          `Table ${pairing.tableNumber}: the black entity is inactive or withdrawn`,
          [black.id]
        )
      }

      if (black.pausedRounds.includes(input.roundNumber)) {
        return fail(
          'PAUSED_ENTITY_PAIRED',
          `Table ${pairing.tableNumber}: a paused entity cannot be paired`,
          [black.id]
        )
      }

      if (entities.has(black.id)) {
        return fail('DUPLICATE_ENTITY', 'A participant appears more than once in the draft', [
          black.id
        ])
      }

      entities.add(black.id)
    }
  }

  let pairingByes = 0
  let scheduledByes = 0

  for (const pairing of input.pairings) {
    if (pairing.byeType === 'PAIRING_BYE') {
      pairingByes += 1
    }

    if (pairing.byeType === 'SCHEDULED_BYE') {
      scheduledByes += 1
    }
  }

  if (pairingByes > 1) {
    return fail('INVALID_BYE', 'A round can have at most one pairing-allocated bye')
  }

  if (scheduledByes > 1) {
    return fail('INVALID_BYE', 'A round can have at most one scheduled bye')
  }

  const expected = input.participants.filter(
    (participant) =>
      participant.isActive &&
      !participant.isWithdrawn &&
      !participant.pausedRounds.includes(input.roundNumber)
  )

  for (const participant of expected) {
    if (!entities.has(participant.id)) {
      return fail(
        'MISSING_PARTICIPANT',
        'Every available participant must appear exactly once in the draft',
        [participant.id]
      )
    }
  }

  const unexpectedByes = input.pairings.filter(
    (pairing) =>
      pairing.byeType === 'REQUESTED_BYE' &&
      !participants.get(pairing.whiteEntityId)?.pausedRounds.includes(input.roundNumber)
  )

  if (unexpectedByes.length > 0) {
    return fail(
      'INVALID_BYE',
      'A requested bye requires the participant to be paused for this round',
      unexpectedByes.map((pairing) => pairing.whiteEntityId)
    )
  }

  return { ok: true }
}

/**
 * Sorts table numbers and keeps the payload deterministic before persistence.
 */
export function normalizeDraftPairings(
  pairings: readonly DraftPairing[]
): DraftPairing[] {
  return [...pairings].sort((left, right) => left.tableNumber - right.tableNumber)
}

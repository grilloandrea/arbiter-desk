import type { GameResult } from '../types'
import type {
  StandingByeType,
  StandingsConfig,
  StandingsError,
  StandingsErrorCode,
  StandingsInput,
  StandingsMatch,
  StandingsParticipant,
  StandingsRound,
  TieBreakCode
} from './types'

const TIE_BREAK_CODES: readonly TieBreakCode[] = [
  'BH-C1',
  'BH',
  'SB',
  'GP',
  'DE',
  'WIN',
  'BWG'
]

const BYE_TYPES: readonly StandingByeType[] = [
  'NONE',
  'PAIRING_BYE',
  'REQUESTED_BYE',
  'SCHEDULED_BYE',
  'FORFEIT'
]

const RESULTS: readonly GameResult[] = [
  'PENDING',
  '1-0',
  '0-1',
  '1/2-1/2',
  '1F-0F',
  '0F-1F',
  '0F-0F',
  'BYE'
]

const NON_FORFEIT_RESULTS: readonly GameResult[] = ['1-0', '0-1', '1/2-1/2']

export interface ValidatedStandingsInput {
  readonly input: StandingsInput
  readonly requestedThroughRound: number | null
  readonly lastIncludedRound: number | null
  readonly includedRounds: readonly StandingsRound[]
}

export type ValidationOutcome =
  | { readonly ok: true; readonly value: ValidatedStandingsInput }
  | { readonly ok: false; readonly error: StandingsError }

function fail(
  code: StandingsErrorCode,
  message: string,
  details: Readonly<Record<string, unknown>>
): ValidationOutcome {
  return { ok: false, error: { code, message, details } }
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function validateConfig(config: StandingsConfig): StandingsError | null {
  if (config === null || typeof config !== 'object') {
    return {
      code: 'INVALID_CONFIG',
      message: 'config is required',
      details: {}
    }
  }

  if (config.mode !== 'INDIVIDUAL' && config.mode !== 'TEAM') {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.mode must be INDIVIDUAL or TEAM',
      details: { mode: config.mode }
    }
  }

  if (config.scoringGame !== '1-0.5-0' && config.scoringGame !== '3-1-0') {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.scoringGame must be 1-0.5-0 or 3-1-0',
      details: { scoringGame: config.scoringGame }
    }
  }

  if (config.scoringMatch !== '2-1-0' && config.scoringMatch !== '3-1-0') {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.scoringMatch must be 2-1-0 or 3-1-0',
      details: { scoringMatch: config.scoringMatch }
    }
  }

  if (config.byePointsMode !== 0 && config.byePointsMode !== 0.5) {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.byePointsMode must be 0 or 0.5',
      details: { byePointsMode: config.byePointsMode }
    }
  }

  if (config.mode === 'TEAM' && !isPositiveInteger(config.boardsPerTeam)) {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.boardsPerTeam must be a positive integer in team mode',
      details: { boardsPerTeam: config.boardsPerTeam }
    }
  }

  if (
    config.boardsPerTeam !== undefined &&
    !isPositiveInteger(config.boardsPerTeam)
  ) {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.boardsPerTeam must be a positive integer when provided',
      details: { boardsPerTeam: config.boardsPerTeam }
    }
  }

  if (
    config.pairingSystem !== undefined &&
    config.pairingSystem !== 'SWISS' &&
    config.pairingSystem !== 'ROUND_ROBIN'
  ) {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.pairingSystem must be SWISS or ROUND_ROBIN',
      details: { pairingSystem: config.pairingSystem }
    }
  }

  if (!Array.isArray(config.tieBreaks)) {
    return {
      code: 'INVALID_CONFIG',
      message: 'config.tieBreaks must be an array',
      details: {}
    }
  }

  const seen = new Set<TieBreakCode>()

  for (const code of config.tieBreaks) {
    if (!TIE_BREAK_CODES.includes(code)) {
      return {
        code: 'INVALID_CONFIG',
        message: `unknown tie-break code: ${String(code)}`,
        details: { code }
      }
    }

    if (seen.has(code)) {
      return {
        code: 'INVALID_CONFIG',
        message: `duplicate tie-break code: ${code}`,
        details: { code }
      }
    }

    seen.add(code)
  }

  return null
}

interface ParticipantIndex {
  readonly byId: ReadonlyMap<string, StandingsParticipant>
  readonly byTpn: ReadonlyMap<number, StandingsParticipant>
}

function validateParticipants(
  participants: readonly StandingsParticipant[]
): ParticipantIndex | StandingsError {
  if (!Array.isArray(participants)) {
    return {
      code: 'INVALID_PARTICIPANT',
      message: 'participants must be an array',
      details: {}
    }
  }

  const byId = new Map<string, StandingsParticipant>()
  const byTpn = new Map<number, StandingsParticipant>()

  for (const participant of participants) {
    if (
      participant === null ||
      typeof participant !== 'object' ||
      typeof participant.id !== 'string' ||
      participant.id.trim() === ''
    ) {
      return {
        code: 'INVALID_PARTICIPANT',
        message: 'every participant needs a non-empty string id',
        details: { participantId: participant?.id }
      }
    }

    if (!isPositiveInteger(participant.tpn)) {
      return {
        code: 'INVALID_PARTICIPANT',
        message: 'every participant needs a positive integer TPN',
        details: { participantId: participant.id, tpn: participant.tpn }
      }
    }

    if (
      participant.displayName !== undefined &&
      typeof participant.displayName !== 'string'
    ) {
      return {
        code: 'INVALID_PARTICIPANT',
        message: 'participant.displayName must be a string when provided',
        details: { participantId: participant.id }
      }
    }

    if (byId.has(participant.id)) {
      return {
        code: 'INVALID_PARTICIPANT',
        message: `duplicate participant id: ${participant.id}`,
        details: { participantId: participant.id }
      }
    }

    if (byTpn.has(participant.tpn)) {
      return {
        code: 'INVALID_PARTICIPANT',
        message: `duplicate TPN: ${participant.tpn}`,
        details: { participantId: participant.id, tpn: participant.tpn }
      }
    }

    byId.set(participant.id, participant)
    byTpn.set(participant.tpn, participant)
  }

  return { byId, byTpn }
}

function validateGames(
  match: StandingsMatch,
  roundNumber: number,
  boardsPerTeam: number
): StandingsError | null {
  const games = match.games

  if (games === undefined) {
    return null
  }

  if (!Array.isArray(games)) {
    return {
      code: 'INVALID_MATCH',
      message: 'match.games must be an array',
      details: { roundNumber, tableNumber: match.tableNumber }
    }
  }

  const boardNumbers = new Set<number>()

  for (const game of games) {
    if (game === null || typeof game !== 'object') {
      return {
        code: 'INVALID_MATCH',
        message: 'every board game must be an object',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    if (!isPositiveInteger(game.boardNumber) || game.boardNumber > boardsPerTeam) {
      return {
        code: 'INVALID_MATCH',
        message: 'boardNumber must be within 1..boardsPerTeam',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          boardNumber: game.boardNumber,
          boardsPerTeam
        }
      }
    }

    if (boardNumbers.has(game.boardNumber)) {
      return {
        code: 'INVALID_MATCH',
        message: `duplicate board number: ${game.boardNumber}`,
        details: { roundNumber, tableNumber: match.tableNumber, boardNumber: game.boardNumber }
      }
    }

    boardNumbers.add(game.boardNumber)

    if (!RESULTS.includes(game.result)) {
      return {
        code: 'INVALID_RESULT',
        message: `unknown board result: ${String(game.result)}`,
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          boardNumber: game.boardNumber,
          result: game.result
        }
      }
    }

    if (game.result === 'BYE') {
      return {
        code: 'INVALID_RESULT',
        message: 'BYE is not a valid board result',
        details: { roundNumber, tableNumber: match.tableNumber, boardNumber: game.boardNumber }
      }
    }

    if (
      game.whitePlayerId !== null &&
      (typeof game.whitePlayerId !== 'string' || game.whitePlayerId.trim() === '')
    ) {
      return {
        code: 'INVALID_MATCH',
        message: 'whitePlayerId must be a non-empty string or null',
        details: { roundNumber, tableNumber: match.tableNumber, boardNumber: game.boardNumber }
      }
    }

    if (
      game.blackPlayerId !== null &&
      (typeof game.blackPlayerId !== 'string' || game.blackPlayerId.trim() === '')
    ) {
      return {
        code: 'INVALID_MATCH',
        message: 'blackPlayerId must be a non-empty string or null',
        details: { roundNumber, tableNumber: match.tableNumber, boardNumber: game.boardNumber }
      }
    }

    if (
      NON_FORFEIT_RESULTS.includes(game.result) &&
      (game.whitePlayerId === null || game.blackPlayerId === null)
    ) {
      return {
        code: 'INVALID_RESULT',
        message: 'an over-the-board result requires both players',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          boardNumber: game.boardNumber,
          result: game.result
        }
      }
    }
  }

  return null
}

function validateMatch(
  match: StandingsMatch,
  round: StandingsRound,
  config: StandingsConfig,
  index: ParticipantIndex,
  seenEntities: Set<string>
): StandingsError | null {
  const roundNumber = round.roundNumber

  if (match === null || typeof match !== 'object') {
    return {
      code: 'INVALID_MATCH',
      message: 'every match must be an object',
      details: { roundNumber }
    }
  }

  if (!isPositiveInteger(match.tableNumber)) {
    return {
      code: 'INVALID_MATCH',
      message: 'tableNumber must be a positive integer',
      details: { roundNumber, tableNumber: match.tableNumber }
    }
  }

  if (!BYE_TYPES.includes(match.byeType)) {
    return {
      code: 'INVALID_MATCH',
      message: `unknown bye type: ${String(match.byeType)}`,
      details: { roundNumber, tableNumber: match.tableNumber, byeType: match.byeType }
    }
  }

  if (typeof match.whiteEntityId !== 'string' || !index.byId.has(match.whiteEntityId)) {
    return {
      code: 'UNKNOWN_ENTITY',
      message: 'whiteEntityId is not a known participant',
      details: {
        roundNumber,
        tableNumber: match.tableNumber,
        entityId: match.whiteEntityId
      }
    }
  }

  if (match.blackEntityId !== null) {
    if (
      typeof match.blackEntityId !== 'string' ||
      !index.byId.has(match.blackEntityId)
    ) {
      return {
        code: 'UNKNOWN_ENTITY',
        message: 'blackEntityId is not a known participant',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          entityId: match.blackEntityId
        }
      }
    }

    if (match.blackEntityId === match.whiteEntityId) {
      return {
        code: 'INVALID_MATCH',
        message: 'a participant cannot be paired against itself',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          entityId: match.whiteEntityId
        }
      }
    }
  }

  const isBye = match.byeType !== 'NONE'

  if (isBye && match.blackEntityId !== null && match.byeType !== 'FORFEIT') {
    return {
      code: 'INVALID_MATCH',
      message: 'pairing, requested and scheduled byes cannot have an opponent',
      details: { roundNumber, tableNumber: match.tableNumber, byeType: match.byeType }
    }
  }

  if (!isBye && match.blackEntityId === null) {
    return {
      code: 'INVALID_MATCH',
      message: 'a played match needs a blackEntityId',
      details: { roundNumber, tableNumber: match.tableNumber }
    }
  }

  if (match.forfeitWinnerEntityId !== undefined) {
    if (match.byeType !== 'FORFEIT') {
      return {
        code: 'INVALID_MATCH',
        message: 'forfeitWinnerEntityId is only valid for a FORFEIT match',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    if (
      match.forfeitWinnerEntityId !== match.whiteEntityId &&
      match.forfeitWinnerEntityId !== match.blackEntityId
    ) {
      return {
        code: 'INVALID_MATCH',
        message: 'forfeitWinnerEntityId must be one of the two entities',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          entityId: match.forfeitWinnerEntityId
        }
      }
    }
  }

  if (match.byeType === 'FORFEIT' && match.forfeitWinnerEntityId === undefined) {
    if (match.blackEntityId !== null) {
      return {
        code: 'INVALID_MATCH',
        message: 'a two-sided forfeit needs forfeitWinnerEntityId',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }
  }

  if (match.requestedByePointsX2 !== undefined) {
    if (match.byeType !== 'REQUESTED_BYE') {
      return {
        code: 'INVALID_MATCH',
        message: 'requestedByePointsX2 is only valid for a REQUESTED_BYE match',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    if (
      !Number.isInteger(match.requestedByePointsX2) ||
      match.requestedByePointsX2 < 0
    ) {
      return {
        code: 'INVALID_MATCH',
        message: 'requestedByePointsX2 must be a non-negative integer',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }
  }

  if (isBye) {
    if (match.result !== undefined) {
      return {
        code: 'INVALID_MATCH',
        message: 'a bye cannot also carry an individual result',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    if (match.games !== undefined && match.games.length > 0) {
      return {
        code: 'INVALID_MATCH',
        message: 'a bye cannot also carry board games',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }
  } else if (config.mode === 'INDIVIDUAL') {
    if (match.games !== undefined && match.games.length > 0) {
      return {
        code: 'INVALID_MATCH',
        message: 'individual matches use result, not board games',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    if (match.result !== undefined) {
      if (!RESULTS.includes(match.result)) {
        return {
          code: 'INVALID_RESULT',
          message: `unknown individual result: ${String(match.result)}`,
          details: { roundNumber, tableNumber: match.tableNumber, result: match.result }
        }
      }

      if (match.result === 'BYE') {
        return {
          code: 'INVALID_RESULT',
          message: 'an individual BYE requires a bye type',
          details: { roundNumber, tableNumber: match.tableNumber }
        }
      }
    }
  } else {
    if (match.result !== undefined) {
      return {
        code: 'INVALID_MATCH',
        message: 'team matches use board games, not a single result',
        details: { roundNumber, tableNumber: match.tableNumber }
      }
    }

    const gamesError = validateGames(match, roundNumber, config.boardsPerTeam ?? 0)

    if (gamesError !== null) {
      return gamesError
    }
  }

  if (seenEntities.has(match.whiteEntityId)) {
    return {
      code: 'INVALID_ROUND',
      message: 'a participant appears more than once in the same round',
      details: {
        roundNumber,
        tableNumber: match.tableNumber,
        entityId: match.whiteEntityId
      }
    }
  }

  seenEntities.add(match.whiteEntityId)

  if (match.blackEntityId !== null) {
    if (seenEntities.has(match.blackEntityId)) {
      return {
        code: 'INVALID_ROUND',
        message: 'a participant appears more than once in the same round',
        details: {
          roundNumber,
          tableNumber: match.tableNumber,
          entityId: match.blackEntityId
        }
      }
    }

    seenEntities.add(match.blackEntityId)
  }

  return null
}

function validateRounds(
  rounds: readonly StandingsRound[],
  config: StandingsConfig,
  index: ParticipantIndex
): StandingsError | null {
  if (!Array.isArray(rounds)) {
    return {
      code: 'INVALID_ROUND',
      message: 'rounds must be an array',
      details: {}
    }
  }

  const roundNumbers = new Set<number>()

  for (const round of rounds) {
    if (
      round === null ||
      typeof round !== 'object' ||
      !isPositiveInteger(round.roundNumber)
    ) {
      return {
        code: 'INVALID_ROUND',
        message: 'every round needs a positive integer roundNumber',
        details: { roundNumber: round?.roundNumber }
      }
    }

    if (roundNumbers.has(round.roundNumber)) {
      return {
        code: 'INVALID_ROUND',
        message: `duplicate round number: ${round.roundNumber}`,
        details: { roundNumber: round.roundNumber }
      }
    }

    roundNumbers.add(round.roundNumber)

    if (!Array.isArray(round.matches)) {
      return {
        code: 'INVALID_ROUND',
        message: 'round.matches must be an array',
        details: { roundNumber: round.roundNumber }
      }
    }

    const tableNumbers = new Set<number>()
    const seenEntities = new Set<string>()

    for (const match of round.matches) {
      if (match !== null && typeof match === 'object' && tableNumbers.has(match.tableNumber)) {
        return {
          code: 'INVALID_MATCH',
          message: `duplicate table number: ${match.tableNumber}`,
          details: { roundNumber: round.roundNumber, tableNumber: match.tableNumber }
        }
      }

      const matchError = validateMatch(match, round, config, index, seenEntities)

      if (matchError !== null) {
        return matchError
      }

      tableNumbers.add(match.tableNumber)
    }
  }

  return null
}

/**
 * Validates the structural contract and returns only the rounds included by
 * `throughRound`. Rounds above the requested limit are ignored, so a live
 * standing is not blocked by draft future data.
 */
export function validateStandingsInput(
  input: StandingsInput,
  throughRound?: number | null
): ValidationOutcome {
  if (input === null || typeof input !== 'object') {
    return fail('INVALID_CONFIG', 'input is required', {})
  }

  const configError = validateConfig(input.config)

  if (configError !== null) {
    return { ok: false, error: configError }
  }

  const participantIndex = validateParticipants(input.participants)

  if ('code' in participantIndex) {
    return { ok: false, error: participantIndex }
  }

  if (throughRound !== undefined && throughRound !== null) {
    if (!isNonNegativeInteger(throughRound)) {
      return fail('INVALID_ROUND', 'throughRound must be a non-negative integer', {
        throughRound
      })
    }
  }

  const requestedThroughRound =
    throughRound === undefined || throughRound === null ? null : throughRound

  if (!Array.isArray(input.rounds)) {
    return fail('INVALID_ROUND', 'rounds must be an array', {})
  }

  // Read round numbers tolerantly so malformed future rounds do not prevent a
  // live standing from being calculated.
  for (const round of input.rounds) {
    if (round === null || typeof round !== 'object' || !isPositiveInteger(round.roundNumber)) {
      return fail('INVALID_ROUND', 'every round needs a positive integer roundNumber', {
        roundNumber: round?.roundNumber
      })
    }
  }

  const includedRounds =
    requestedThroughRound === null
      ? [...input.rounds]
      : input.rounds.filter((round) => round.roundNumber <= requestedThroughRound)

  const duplicateIncluded = new Set<number>()

  for (const round of includedRounds) {
    if (duplicateIncluded.has(round.roundNumber)) {
      return fail('INVALID_ROUND', `duplicate round number: ${round.roundNumber}`, {
        roundNumber: round.roundNumber
      })
    }

    duplicateIncluded.add(round.roundNumber)
  }

  const roundError = validateRounds(includedRounds, input.config, participantIndex)

  if (roundError !== null) {
    return { ok: false, error: roundError }
  }

  const sortedRounds = [...includedRounds].sort(
    (left, right) => left.roundNumber - right.roundNumber
  )

  const lastIncludedRound =
    sortedRounds.length === 0
      ? null
      : sortedRounds[sortedRounds.length - 1].roundNumber

  return {
    ok: true,
    value: {
      input,
      requestedThroughRound,
      lastIncludedRound,
      includedRounds: sortedRounds
    }
  }
}

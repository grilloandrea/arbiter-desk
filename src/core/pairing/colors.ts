import type { Color, EntityId, PairingParticipant } from '../types'

export type ColorPreferenceKind = 'ABSOLUTE' | 'STRONG' | 'MILD' | 'NONE'

export interface ColorState {
  readonly history: readonly Color[]
  readonly colorDiff: number
  readonly lastColor: Color | null
  readonly lastTwoSameColor: Color | null
}

export interface ColorPreference {
  readonly kind: ColorPreferenceKind
  readonly color: Color | null
  readonly strength: 0 | 1 | 2 | 3
}

export type ColorViolationCode = 'COLOR_DIFF_EXCEEDS_2' | 'THREE_CONSECUTIVE_COLORS'

export interface ColorViolation {
  readonly participantId: EntityId
  readonly code: ColorViolationCode
}

export interface ColorAssignment {
  readonly whiteEntityId: EntityId
  readonly blackEntityId: EntityId
  readonly valid: boolean
  readonly preferencePenalty: number
  readonly hardViolationCount: number
  readonly violations: readonly ColorViolation[]
  readonly recencyScore: number
}

export function getColorState(history: readonly Color[]): ColorState {
  let whiteCount = 0
  let blackCount = 0

  for (const color of history) {
    if (color === 'W') {
      whiteCount += 1
    } else {
      blackCount += 1
    }
  }

  const lastColor = history.length === 0 ? null : history[history.length - 1] ?? null
  const previousColor = history.length < 2 ? null : history[history.length - 2] ?? null
  const lastTwoSameColor =
    lastColor !== null && previousColor === lastColor ? lastColor : null

  return {
    history,
    colorDiff: whiteCount - blackCount,
    lastColor,
    lastTwoSameColor
  }
}

export function getColorPreference(state: ColorState): ColorPreference {
  if (state.history.length === 0) {
    return { kind: 'NONE', color: null, strength: 0 }
  }

  if (state.lastTwoSameColor !== null) {
    return {
      kind: 'ABSOLUTE',
      color: state.lastTwoSameColor === 'W' ? 'B' : 'W',
      strength: 3
    }
  }

  if (state.colorDiff >= 2) {
    return { kind: 'ABSOLUTE', color: 'B', strength: 3 }
  }

  if (state.colorDiff <= -2) {
    return { kind: 'ABSOLUTE', color: 'W', strength: 3 }
  }

  if (state.colorDiff === 1) {
    return { kind: 'STRONG', color: 'B', strength: 2 }
  }

  if (state.colorDiff === -1) {
    return { kind: 'STRONG', color: 'W', strength: 2 }
  }

  return {
    kind: 'MILD',
    color: state.lastColor === 'W' ? 'B' : 'W',
    strength: 1
  }
}

export function preferencePenalty(state: ColorState, assignedColor: Color): number {
  const preference = getColorPreference(state)

  if (preference.kind === 'NONE' || preference.color === assignedColor) {
    return 0
  }

  return preference.strength
}

function colorRecency(state: ColorState, color: Color): number {
  for (let index = state.history.length - 1; index >= 0; index -= 1) {
    if (state.history[index] === color) {
      return state.history.length - index
    }
  }

  return state.history.length + 1
}

function prospectiveViolations(
  participant: PairingParticipant,
  state: ColorState,
  assignedColor: Color
): ColorViolation[] {
  const violations: ColorViolation[] = []
  const delta = assignedColor === 'W' ? 1 : -1
  const nextDiff = state.colorDiff + delta

  if (Math.abs(nextDiff) > 2) {
    violations.push({
      participantId: participant.id,
      code: 'COLOR_DIFF_EXCEEDS_2'
    })
  }

  if (state.history.length >= 2) {
    const last = state.history[state.history.length - 1]
    const previous = state.history[state.history.length - 2]

    if (last === assignedColor && previous === assignedColor) {
      violations.push({
        participantId: participant.id,
        code: 'THREE_CONSECUTIVE_COLORS'
      })
    }
  }

  return violations
}

interface OrientationEvaluation extends ColorAssignment {
  readonly whiteTpn: number
}

function evaluateOrientation(
  white: PairingParticipant,
  black: PairingParticipant
): OrientationEvaluation {
  const whiteState = getColorState(white.colorHistory)
  const blackState = getColorState(black.colorHistory)
  const whiteViolations = prospectiveViolations(white, whiteState, 'W')
  const blackViolations = prospectiveViolations(black, blackState, 'B')
  const violations = [...whiteViolations, ...blackViolations]

  return {
    whiteEntityId: white.id,
    blackEntityId: black.id,
    valid: violations.length === 0,
    preferencePenalty:
      preferencePenalty(whiteState, 'W') + preferencePenalty(blackState, 'B'),
    hardViolationCount: violations.length,
    violations,
    recencyScore: colorRecency(whiteState, 'W') + colorRecency(blackState, 'B'),
    whiteTpn: white.tpn
  }
}

function compareEvaluations(left: OrientationEvaluation, right: OrientationEvaluation): number {
  if (left.hardViolationCount !== right.hardViolationCount) {
    return left.hardViolationCount - right.hardViolationCount
  }

  if (left.preferencePenalty !== right.preferencePenalty) {
    return left.preferencePenalty - right.preferencePenalty
  }

  if (left.recencyScore !== right.recencyScore) {
    return right.recencyScore - left.recencyScore
  }

  if (left.whiteTpn !== right.whiteTpn) {
    return left.whiteTpn - right.whiteTpn
  }

  return left.whiteEntityId < right.whiteEntityId ? -1 : 1
}

/**
 * Chooses the best orientation for a pair. When both orientations are invalid,
 * the result is still returned with `valid: false` so the caller can decide
 * whether a last-round exception is admissible.
 */
export function findBestColorAssignment(
  first: PairingParticipant,
  second: PairingParticipant
): ColorAssignment {
  const firstWhite = evaluateOrientation(first, second)
  const secondWhite = evaluateOrientation(second, first)

  const chosen =
    compareEvaluations(firstWhite, secondWhite) <= 0 ? firstWhite : secondWhite

  return {
    whiteEntityId: chosen.whiteEntityId,
    blackEntityId: chosen.blackEntityId,
    valid: chosen.valid,
    preferencePenalty: chosen.preferencePenalty,
    hardViolationCount: chosen.hardViolationCount,
    violations: chosen.violations,
    recencyScore: chosen.recencyScore
  }
}

/**
 * First-round colour allocation: the higher TPN receives the configured
 * initial colour on odd tables and the opposite colour on even tables.
 */
export function assignFirstRoundColors(
  higherTpn: PairingParticipant,
  lowerTpn: PairingParticipant,
  tableNumber: number,
  initialColor: Color
): ColorAssignment {
  if (!Number.isInteger(tableNumber) || tableNumber < 1) {
    throw new RangeError('tableNumber must be a positive integer')
  }

  const higherGetsInitial = tableNumber % 2 === 1
  const higherColor = higherGetsInitial
    ? initialColor
    : initialColor === 'W'
      ? 'B'
      : 'W'

  return {
    whiteEntityId: higherColor === 'W' ? higherTpn.id : lowerTpn.id,
    blackEntityId: higherColor === 'B' ? higherTpn.id : lowerTpn.id,
    valid: true,
    preferencePenalty: 0,
    hardViolationCount: 0,
    violations: [],
    recencyScore: 0
  }
}

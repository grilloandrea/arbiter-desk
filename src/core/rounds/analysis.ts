import type { Color } from '../types'
import type {
  AnalysisParticipant,
  RoundAnalysisInput,
  RoundWarningDetail
} from './types'

function colorDifference(colors: readonly Color[]): number {
  return colors.reduce((total, color) => total + (color === 'W' ? 1 : -1), 0)
}

function hasThreeInARow(colors: readonly Color[]): boolean {
  if (colors.length < 3) {
    return false
  }

  const last = colors[colors.length - 1]
  return (
    colors[colors.length - 2] === last && colors[colors.length - 3] === last
  )
}

function addedColor(
  participant: AnalysisParticipant,
  match: RoundAnalysisInput['matches'][number],
  mode: RoundAnalysisInput['mode']
): Color | null {
  if (match.byeType !== 'NONE') {
    return null
  }

  const games = match.games ?? []

  if (mode === 'TEAM') {
    if (games.length > 0 && games.every((game) => game.result === '0F-0F')) {
      return null
    }

    if (match.whiteEntityId === participant.id) {
      return 'W'
    }

    if (match.blackEntityId === participant.id) {
      return 'B'
    }

    return null
  }

  const result = games[0]?.result

  if (result === '1F-0F' || result === '0F-1F' || result === '0F-0F') {
    return null
  }

  if (match.whiteEntityId === participant.id) {
    return 'W'
  }

  if (match.blackEntityId === participant.id) {
    return 'B'
  }

  return null
}

function pairWarnings(
  match: RoundAnalysisInput['matches'][number],
  white: AnalysisParticipant,
  black: AnalysisParticipant,
  mode: RoundAnalysisInput['mode']
): RoundWarningDetail[] {
  const warnings: RoundWarningDetail[] = []
  const entityIds = [white.id, black.id]

  if (
    white.opponentIds.includes(black.id) ||
    black.opponentIds.includes(white.id)
  ) {
    warnings.push({
      code: 'REMATCH',
      severity: 'WARNING',
      message: `Table ${match.tableNumber} pairs two participants who have already met`,
      entityIds,
      tableNumber: match.tableNumber
    })
  }

  const colorChecks = [
    { participant: white, color: addedColor(white, match, mode) },
    { participant: black, color: addedColor(black, match, mode) }
  ]

  for (const check of colorChecks) {
    if (check.color === null) {
      continue
    }

    const history = [...check.participant.colorHistory, check.color]

    if (hasThreeInARow(history)) {
      warnings.push({
        code: 'COLOR_THREE_IN_A_ROW',
        severity: 'WARNING',
        message: `Table ${match.tableNumber} gives ${check.participant.id} three consecutive games with the same colour`,
        entityIds: [check.participant.id],
        tableNumber: match.tableNumber
      })
    }

    if (Math.abs(colorDifference(history)) > 2) {
      warnings.push({
        code: 'COLOR_DIFF_EXCEEDED',
        severity: 'WARNING',
        message: `Table ${match.tableNumber} pushes the colour difference of ${check.participant.id} beyond two`,
        entityIds: [check.participant.id],
        tableNumber: match.tableNumber
      })
    }
  }

  const direction =
    white.scoreX2 > black.scoreX2
      ? { higher: white, lower: black }
      : black.scoreX2 > white.scoreX2
        ? { higher: black, lower: white }
        : null

  if (direction !== null) {
    if (direction.higher.lastFloat === 'DOWN') {
      warnings.push({
        code: 'DOUBLE_FLOAT',
        severity: 'WARNING',
        message: `Table ${match.tableNumber} floats ${direction.higher.id} down for a second consecutive round`,
        entityIds: [direction.higher.id],
        tableNumber: match.tableNumber
      })
    }

    if (direction.lower.lastFloat === 'UP') {
      warnings.push({
        code: 'DOUBLE_FLOAT',
        severity: 'WARNING',
        message: `Table ${match.tableNumber} floats ${direction.lower.id} up for a second consecutive round`,
        entityIds: [direction.lower.id],
        tableNumber: match.tableNumber
      })
    }
  }

  return warnings
}

function byeWarnings(
  match: RoundAnalysisInput['matches'][number],
  participant: AnalysisParticipant
): RoundWarningDetail[] {
  const warnings: RoundWarningDetail[] = []

  if (match.byeType === 'PAIRING_BYE') {
    warnings.push({
      code: 'PAIRING_BYE_ASSIGNED',
      severity: 'INFO',
      message: `Table ${match.tableNumber} assigns a pairing-allocated bye`,
      entityIds: [participant.id],
      tableNumber: match.tableNumber
    })

    if (participant.hasPairingBye) {
      warnings.push({
        code: 'BYE_REPEATED',
        severity: 'WARNING',
        message: `Table ${match.tableNumber} assigns a second pairing bye to ${participant.id}`,
        entityIds: [participant.id],
        tableNumber: match.tableNumber
      })
    }
  }

  return warnings
}

/**
 * Non-blocking arbitration warnings for one generated or manually edited round.
 * Structural corruption is rejected before this function is called.
 */
export function analyzeRound(input: RoundAnalysisInput): RoundWarningDetail[] {
  const byId = new Map(input.participants.map((participant) => [participant.id, participant]))
  const warnings: RoundWarningDetail[] = []

  for (const match of input.matches) {
    const white = byId.get(match.whiteEntityId)

    if (white === undefined) {
      continue
    }

    if (match.blackEntityId === null) {
      warnings.push(...byeWarnings(match, white))
      continue
    }

    const black = byId.get(match.blackEntityId)

    if (black === undefined) {
      continue
    }

    warnings.push(...pairWarnings(match, white, black, input.mode))
  }

  const seen = new Set<string>()
  const unique: RoundWarningDetail[] = []

  for (const warning of warnings) {
    const key = `${warning.tableNumber ?? 0}\u0000${warning.code}\u0000${[...warning.entityIds].sort().join('\u0000')}`

    if (!seen.has(key)) {
      seen.add(key)
      unique.push(warning)
    }
  }

  return unique.sort((left, right) => {
    const leftTable = left.tableNumber ?? 0
    const rightTable = right.tableNumber ?? 0

    if (leftTable !== rightTable) {
      return leftTable - rightTable
    }

    if (left.code !== right.code) {
      return left.code < right.code ? -1 : 1
    }

    return left.entityIds.join('\u0000') < right.entityIds.join('\u0000') ? -1 : 1
  })
}

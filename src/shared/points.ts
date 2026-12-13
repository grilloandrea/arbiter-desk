/**
 * Chess scores are stored as integer half-points to avoid floating-point
 * accumulation in standings and tie-breaks.
 *
 * 0.0 -> 0, 0.5 -> 1, 1.0 -> 2, 1.5 -> 3, 2.0 -> 4, ...
 */
export function pointsToX2(points: number): number {
  if (!Number.isFinite(points)) {
    throw new RangeError('Points must be a finite number')
  }

  if (points < 0) {
    throw new RangeError('Points must not be negative')
  }

  const doubled = points * 2
  const rounded = Math.round(doubled)

  if (Math.abs(doubled - rounded) > 1e-9) {
    throw new RangeError(`Points must use half-point increments: received ${points}`)
  }

  return rounded
}

export function assertX2(value: number, label = 'value'): number {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${label} must be a non-negative integer half-point value`)
  }

  return value
}

export function x2ToPoints(value: number): number {
  return assertX2(value) / 2
}

export function sumX2(values: readonly number[]): number {
  return values.reduce((total, value) => total + assertX2(value), 0)
}

/**
 * Formats a half-point score with one decimal digit and Italian separators.
 * UI consumers should additionally apply the `.numeric` class so digits and
 * decimal separators stay aligned in tables.
 */
export function formatPoints(value: number, locale = 'it-IT'): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  }).format(x2ToPoints(value))
}

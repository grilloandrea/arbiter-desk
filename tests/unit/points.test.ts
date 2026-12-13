import { describe, expect, it } from 'vitest'
import {
  assertX2,
  formatPoints,
  pointsToX2,
  sumX2,
  x2ToPoints
} from '../../src/shared/points'

describe('half-point integer arithmetic', () => {
  it('converts canonical chess scores to half-point integers', () => {
    expect(pointsToX2(0)).toBe(0)
    expect(pointsToX2(0.5)).toBe(1)
    expect(pointsToX2(1)).toBe(2)
    expect(pointsToX2(1.5)).toBe(3)
    expect(pointsToX2(2)).toBe(4)
    expect(pointsToX2(3)).toBe(6)
  })

  it('rejects scores outside half-point increments', () => {
    expect(() => pointsToX2(0.25)).toThrow(RangeError)
    expect(() => pointsToX2(1.1)).toThrow(RangeError)
  })

  it('rejects non-finite and negative scores', () => {
    expect(() => pointsToX2(Number.NaN)).toThrow(RangeError)
    expect(() => pointsToX2(Number.POSITIVE_INFINITY)).toThrow(RangeError)
    expect(() => pointsToX2(-0.5)).toThrow(RangeError)
  })

  it('round-trips half-point integers without floating point drift', () => {
    for (let value = 0; value <= 20; value += 1) {
      expect(pointsToX2(x2ToPoints(value))).toBe(value)
    }
  })

  it('sums only integer half-point values', () => {
    expect(sumX2([2, 1, 0, 3])).toBe(6)
    expect(() => sumX2([2, 1.5])).toThrow(RangeError)
    expect(() => assertX2(-1)).toThrow(RangeError)
  })

  it('formats scores with one decimal digit', () => {
    expect(formatPoints(0)).toBe('0,0')
    expect(formatPoints(1)).toBe('0,5')
    expect(formatPoints(2)).toBe('1,0')
    expect(formatPoints(7)).toBe('3,5')
  })
})

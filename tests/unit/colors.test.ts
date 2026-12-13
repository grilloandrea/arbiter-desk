import { describe, expect, it } from 'vitest'
import {
  assignFirstRoundColors,
  findBestColorAssignment,
  getColorPreference,
  getColorState
} from '../../src/core/pairing/colors'
import { participant } from '../helpers/pairing'

describe('colour state and preferences', () => {
  it('derives difference and last colours from played games only', () => {
    const state = getColorState(['W', 'W', 'B'])

    expect(state.colorDiff).toBe(1)
    expect(state.lastColor).toBe('B')
    expect(state.lastTwoSameColor).toBeNull()
  })

  it('implements absolute, strong and mild preferences', () => {
    expect(getColorPreference(getColorState([]))).toEqual({
      kind: 'NONE',
      color: null,
      strength: 0
    })

    expect(getColorPreference(getColorState(['W']))).toEqual({
      kind: 'STRONG',
      color: 'B',
      strength: 2
    })

    expect(getColorPreference(getColorState(['B']))).toEqual({
      kind: 'STRONG',
      color: 'W',
      strength: 2
    })

    expect(getColorPreference(getColorState(['W', 'B']))).toEqual({
      kind: 'MILD',
      color: 'W',
      strength: 1
    })

    expect(getColorPreference(getColorState(['W', 'W']))).toEqual({
      kind: 'ABSOLUTE',
      color: 'B',
      strength: 3
    })

    expect(getColorPreference(getColorState(['B', 'B']))).toEqual({
      kind: 'ABSOLUTE',
      color: 'W',
      strength: 3
    })

    expect(getColorPreference(getColorState(['W', 'B', 'W', 'W']))).toEqual({
      kind: 'ABSOLUTE',
      color: 'B',
      strength: 3
    })
  })
})

describe('pair colour assignment', () => {
  it('grants both strong preferences when possible', () => {
    const whiteSeeker = participant({ id: 'black-history', tpn: 1, colorHistory: ['W'] })
    const blackSeeker = participant({ id: 'white-history', tpn: 2, colorHistory: ['B'] })

    const assignment = findBestColorAssignment(whiteSeeker, blackSeeker)

    expect(assignment.valid).toBe(true)
    expect(assignment.preferencePenalty).toBe(0)
    expect(assignment.whiteEntityId).toBe('white-history')
    expect(assignment.blackEntityId).toBe('black-history')
  })

  it('grants both absolute preferences when possible', () => {
    const needsBlack = participant({ id: 'needs-black', tpn: 1, colorHistory: ['W', 'W'] })
    const needsWhite = participant({ id: 'needs-white', tpn: 2, colorHistory: ['B', 'B'] })

    const assignment = findBestColorAssignment(needsBlack, needsWhite)

    expect(assignment.valid).toBe(true)
    expect(assignment.preferencePenalty).toBe(0)
    expect(assignment.whiteEntityId).toBe('needs-white')
    expect(assignment.blackEntityId).toBe('needs-black')
  })

  it('accepts a preference violation when a legal orientation exists', () => {
    const needsBlack = participant({ id: 'absolute', tpn: 1, colorHistory: ['W', 'W'] })
    const strongBlack = participant({ id: 'strong', tpn: 2, colorHistory: ['W'] })

    const assignment = findBestColorAssignment(needsBlack, strongBlack)

    expect(assignment.valid).toBe(true)
    expect(assignment.preferencePenalty).toBeGreaterThan(0)
  })

  it('marks a pair invalid when neither orientation satisfies hard colour rules', () => {
    const first = participant({ id: 'first', tpn: 1, colorHistory: ['B', 'B'] })
    const second = participant({ id: 'second', tpn: 2, colorHistory: ['B', 'B'] })

    const assignment = findBestColorAssignment(first, second)

    expect(assignment.valid).toBe(false)
    expect(assignment.hardViolationCount).toBeGreaterThan(0)
    expect(assignment.violations.length).toBeGreaterThan(0)
  })

  it('alternates the higher TPN colour by table in round one', () => {
    const highOne = participant({ id: 'one', tpn: 1 })
    const lowOne = participant({ id: 'three', tpn: 3 })
    const highTwo = participant({ id: 'two', tpn: 2 })
    const lowTwo = participant({ id: 'four', tpn: 4 })

    expect(assignFirstRoundColors(highOne, lowOne, 1, 'W')).toMatchObject({
      whiteEntityId: 'one',
      blackEntityId: 'three'
    })
    expect(assignFirstRoundColors(highTwo, lowTwo, 2, 'W')).toMatchObject({
      whiteEntityId: 'four',
      blackEntityId: 'two'
    })
    expect(assignFirstRoundColors(highOne, lowOne, 3, 'W')).toMatchObject({
      whiteEntityId: 'one',
      blackEntityId: 'three'
    })
  })
})

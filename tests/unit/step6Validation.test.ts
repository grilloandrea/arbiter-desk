import { describe, expect, it } from 'vitest'
import {
  validatePrintFilter,
  validatePrintReadyDiagnostics,
  validatePrintRequest,
  validateProjectorSnapshotRequest,
  validateProjectorUpdate
} from '../../src/main/ipc/validation'

describe('Step 6 IPC DTO validation', () => {
  it('validates print filters for every quick filter kind', () => {
    expect(validatePrintFilter({ kind: 'ALL', extra: true })).toEqual({ kind: 'ALL' })
    expect(validatePrintFilter({ kind: 'FEMALE' })).toEqual({ kind: 'FEMALE' })
    expect(validatePrintFilter({ kind: 'UNDER', ageLimit: 18 })).toEqual({
      kind: 'UNDER',
      ageLimit: 18
    })
    expect(validatePrintFilter({ kind: 'OVER', ageLimit: 50 })).toEqual({
      kind: 'OVER',
      ageLimit: 50
    })
    expect(
      validatePrintFilter({ kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 })
    ).toEqual({ kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 })
    expect(validatePrintFilter({ kind: 'ELO_BAND', eloMin: 2400 })).toEqual({
      kind: 'ELO_BAND',
      eloMin: 2400,
      eloMax: null
    })

    expect(() => validatePrintFilter({ kind: 'UNDER' })).toThrow()
    expect(() => validatePrintFilter({ kind: 'OVER', ageLimit: 0 })).toThrow()
    expect(() =>
      validatePrintFilter({ kind: 'ELO_BAND', eloMin: 2100, eloMax: 1800 })
    ).toThrow()
    expect(() => validatePrintFilter({ kind: 'ELO_BAND' })).toThrow()
    expect(() => validatePrintFilter({ kind: 'UNKNOWN' })).toThrow()
  })

  it('validates print requests and round numbers', () => {
    expect(validatePrintRequest({ kind: 'ROSTER' })).toEqual({ kind: 'ROSTER' })
    expect(
      validatePrintRequest({
        kind: 'PAIRINGS',
        roundNumber: 3,
        filter: { kind: 'FEMALE' }
      })
    ).toEqual({
      kind: 'PAIRINGS',
      roundNumber: 3,
      filter: { kind: 'FEMALE' }
    })
    expect(validatePrintRequest({ kind: 'SCORESHEETS', roundNumber: null })).toEqual({
      kind: 'SCORESHEETS'
    })
    expect(() => validatePrintRequest({ kind: 'UNKNOWN' })).toThrow()
    expect(() => validatePrintRequest({ kind: 'PAIRINGS', roundNumber: 0 })).toThrow()
    expect(() => validatePrintRequest(null)).toThrow()
  })

  it('validates projector updates, themes, displays and speed limits', () => {
    expect(
      validateProjectorUpdate({
        view: 'STANDINGS',
        roundNumber: null,
        filter: { kind: 'UNDER', ageLimit: 16 },
        theme: 'light',
        autoScroll: true,
        autoScrollSpeed: 40,
        fullscreen: true,
        displayId: 123
      })
    ).toEqual({
      view: 'STANDINGS',
      roundNumber: null,
      filter: { kind: 'UNDER', ageLimit: 16 },
      theme: 'light',
      autoScroll: true,
      autoScrollSpeed: 40,
      fullscreen: true,
      displayId: 123
    })
    expect(validateProjectorUpdate({})).toEqual({})
    expect(validateProjectorUpdate({ displayId: null })).toEqual({ displayId: null })
    expect(validateProjectorUpdate({ roundNumber: 2 })).toEqual({ roundNumber: 2 })

    expect(() => validateProjectorUpdate({ view: 'EDIT' })).toThrow()
    expect(() => validateProjectorUpdate({ theme: 'neon' })).toThrow()
    expect(() => validateProjectorUpdate({ autoScrollSpeed: 2 })).toThrow()
    expect(() => validateProjectorUpdate({ autoScrollSpeed: 301 })).toThrow()
    expect(() => validateProjectorUpdate({ displayId: 1.5 })).toThrow()
    expect(() => validateProjectorUpdate({ roundNumber: -1 })).toThrow()
    expect(() => validateProjectorUpdate({ fullscreen: 'yes' })).toThrow()
  })

  it('validates print ready diagnostics', () => {
    expect(validatePrintReadyDiagnostics(undefined)).toBeUndefined()
    expect(validatePrintReadyDiagnostics({ overflowPages: [] })).toEqual({
      overflowPages: []
    })
    expect(validatePrintReadyDiagnostics({ overflowPages: [2, 2, 5] })).toEqual({
      overflowPages: [2, 5]
    })
    expect(() => validatePrintReadyDiagnostics({ overflowPages: [0] })).toThrow()
    expect(() => validatePrintReadyDiagnostics({})).toThrow()
  })

  it('validates projector snapshot scopes and removes duplicates', () => {
    expect(validateProjectorSnapshotRequest(undefined)).toEqual({})
    expect(validateProjectorSnapshotRequest({})).toEqual({})
    expect(validateProjectorSnapshotRequest({ scopes: [] })).toEqual({ scopes: [] })
    expect(
      validateProjectorSnapshotRequest({
        scopes: ['PAIRINGS', 'STANDINGS', 'PAIRINGS']
      })
    ).toEqual({ scopes: ['PAIRINGS', 'STANDINGS'] })
    expect(() => validateProjectorSnapshotRequest({ scopes: ['DISPLAY'] })).toThrow()
    expect(() => validateProjectorSnapshotRequest({ scopes: 'PAIRINGS' })).toThrow()
  })
})

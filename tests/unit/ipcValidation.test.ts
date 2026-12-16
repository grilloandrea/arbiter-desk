import { describe, expect, it } from 'vitest'
import {
  validateAuditListRequest,
  validateBackupInput,
  validateFileName,
  validatePlayerCreate,
  validateTournamentSettings,
  validateStatus
} from '../../src/main/ipc/validation'
import { tournamentSettings, playerDraft } from '../helpers/database'

describe('IPC DTO validation', () => {
  it('accepts a valid tournament configuration', () => {
    expect(validateTournamentSettings(tournamentSettings())).toMatchObject({
      name: 'Torneo Test',
      mode: 'INDIVIDUAL',
      totalRounds: 5
    })
  })

  it('rejects duplicate or unknown tie-breaks', () => {
    expect(() =>
      validateTournamentSettings(tournamentSettings({ tieBreaks: ['BH', 'BH'] }))
    ).toThrow()

    expect(() =>
      validateTournamentSettings({
        ...tournamentSettings(),
        tieBreaks: ['UNKNOWN' as never]
      })
    ).toThrow()
  })

  it('rejects invalid player fields and team identifiers with path separators', () => {
    expect(() =>
      validatePlayerCreate({ ...playerDraft('Mario', 'Rossi'), gender: 'X' })
    ).toThrow()

    expect(() => validateFileName('../torneo.db')).toThrow()
    expect(() => validateFileName('..\\torneo.db')).toThrow()
    expect(validateFileName('arbiterdesk-a.db')).toBe('arbiterdesk-a.db')
  })

  it('rejects invalid backup reasons and statuses', () => {
    expect(() => validateBackupInput({ reason: 'UNKNOWN' })).toThrow()
    expect(() => validateStatus('ARCHIVED')).toThrow()
    expect(validateStatus('ACTIVE')).toBe('ACTIVE')
  })

  it('validates audit pagination with a default page of 50', () => {
    expect(validateAuditListRequest(undefined)).toEqual({ offset: 0, limit: 50 })
    expect(validateAuditListRequest({})).toEqual({ offset: 0, limit: 50 })
    expect(validateAuditListRequest({ offset: 5, limit: 10 })).toEqual({
      offset: 5,
      limit: 10
    })
    expect(() => validateAuditListRequest({ offset: -1 })).toThrow()
    expect(() => validateAuditListRequest({ offset: 1.5 })).toThrow()
    expect(() => validateAuditListRequest({ limit: 0 })).toThrow()
    expect(() => validateAuditListRequest({ limit: 201 })).toThrow()
  })
})

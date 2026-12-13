import { describe, expect, it } from 'vitest'
import {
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
})

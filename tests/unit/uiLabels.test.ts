import { describe, expect, it } from 'vitest'
import {
  backupReasonLabel,
  byeTypeLabel,
  duplicateStrategyLabel,
  friendlyErrorCode,
  gameResultLabel,
  importRowMessage,
  initialRankingLabel,
  roundStatusLabel,
  roundWarningMessage,
  standingsWarningMessage,
  tieBreakLabel,
  tieBreakShortLabel,
  tournamentStatusLabel
} from '../../src/renderer/src/lib/labels'
import { presentError, UiError } from '../../src/renderer/src/lib/format'

describe('presentation labels', () => {
  it('translates every tournament and round status without raw enum values', () => {
    expect(['SETUP', 'ACTIVE', 'COMPLETED'].map((value) =>
      tournamentStatusLabel(value as 'SETUP' | 'ACTIVE' | 'COMPLETED')
    )).toEqual(['Preparazione', 'In corso', 'Concluso'])

    expect(['DRAFT', 'PUBLISHED', 'COMPLETED'].map((value) =>
      roundStatusLabel(value as 'DRAFT' | 'PUBLISHED' | 'COMPLETED')
    )).toEqual(['Bozza', 'Pubblicato', 'Concluso'])
  })

  it('translates byes, results and initial ranking', () => {
    expect(byeTypeLabel('PAIRING_BYE')).toBe('Riposo (BYE)')
    expect(byeTypeLabel('REQUESTED_BYE')).toBe('Riposo richiesto')
    expect(byeTypeLabel('SCHEDULED_BYE')).toBe('Riposo da calendario')
    expect(byeTypeLabel('FORFEIT')).toBe('Forfait')
    expect(byeTypeLabel('NONE')).toBe('')

    expect(gameResultLabel('PENDING')).toBe('Da giocare')
    expect(gameResultLabel('1/2-1/2')).toBe('½–½')
    expect(gameResultLabel('BYE')).toBe('Riposo')

    expect(initialRankingLabel('FIDE_FSI')).toBe('Elo FIDE, poi FSI')
    expect(initialRankingLabel('MANUAL')).toBe('Ordine manuale')
    expect(initialRankingLabel('RANDOM')).toBe('Ordine casuale')
  })

  it('translates every backup reason and duplicate strategy', () => {
    const reasons = [
      'MANUAL',
      'MASS_IMPORT',
      'ROUND_GENERATION',
      'RETROACTIVE_CORRECTION',
      'RESTORE',
      'DESTRUCTIVE_OPERATION',
      'BEFORE_IMPORT_DATABASE',
      'BEFORE_IMPORT_JSON'
    ]

    for (const reason of reasons) {
      const label = backupReasonLabel(reason)
      expect(label.length).toBeGreaterThan(0)
      expect(label).not.toBe(reason)
    }

    expect(duplicateStrategyLabel('SKIP')).toBe('Ignora i duplicati')
    expect(duplicateStrategyLabel('UPDATE')).toBe('Aggiorna gli esistenti')
    expect(duplicateStrategyLabel('CREATE')).toBe('Crea comunque')
  })

  it('uses readable tie-break names in admin and projector headers', () => {
    expect(tieBreakLabel('GP')).toBe('Punti scacchiere')
    expect(tieBreakLabel('WIN')).toBe('Vittorie')
    expect(tieBreakLabel('BWG')).toBe('Vittorie col Nero')
    expect(tieBreakLabel('DE')).toBe('Scontro diretto')
    expect(tieBreakShortLabel('GP')).toBe('Scacchiere')
    expect(tieBreakShortLabel('BWG')).toBe('Vitt. Nero')
  })
})

describe('warning and error presentation', () => {
  it('describes round warnings in Italian without leaking codes', () => {
    const codes = [
      'REMATCH',
      'COLOR_THREE_IN_A_ROW',
      'COLOR_DIFF_EXCEEDED',
      'DOUBLE_FLOAT',
      'BYE_REPEATED',
      'PAIRING_BYE_ASSIGNED',
      'MANUAL_PAIRING',
      'COLOR_EXCEPTION',
      'PREVIOUS_ROUND_NOT_COMPLETED',
      'CACHE_MISMATCH'
    ]

    for (const code of codes) {
      const message = roundWarningMessage(code, { name: 'Mario Rossi' })
      expect(message.length).toBeGreaterThan(0)
      expect(message).not.toContain(code)
      expect(message).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i)
    }

    expect(roundWarningMessage('BYE_REPEATED', { name: 'Anna Bianchi' })).toContain(
      'Anna Bianchi'
    )
  })

  it('keeps round and table numbers in standings warnings', () => {
    expect(
      standingsWarningMessage('PENDING_RESULTS', 'Round 3 table 7 has a pending result.')
    ).toBe('Turno 3, tavolo 7: risultato ancora da inserire.')
    expect(
      standingsWarningMessage('DOUBLE_FORFEIT', 'Round 2 table 1 contains a double forfeit board.')
    ).toBe('Turno 2, tavolo 1: doppio forfait.')
    expect(standingsWarningMessage('BUCHHOLZ_IN_ROUND_ROBIN', 'x')).toContain('Buchholz')
    expect(standingsWarningMessage('GP_IGNORED_IN_INDIVIDUAL', 'x')).toContain(
      'tornei a squadre'
    )
  })

  it('translates known import row errors and falls back safely', () => {
    expect(importRowMessage('firstName and lastName are required')).toBe(
      'Nome e cognome sono obbligatori.'
    )
    expect(importRowMessage('TPN 12 is already in use')).toBe(
      'Il numero TPN 12 è già in uso.'
    )
    expect(importRowMessage('Roster order 3 is already in use for this team')).toContain(
      'ordine in formazione 3'
    )
    expect(importRowMessage('something unexpected')).toBe(
      'Riga non importata: controlla i dati.'
    )
  })

  it('hides raw English messages behind a technical detail', () => {
    const error = new UiError('ROUND_NOT_FOUND', 'Round 9 does not exist')
    const presentation = presentError(error)
    expect(presentation.message).toBe('Turno non trovato.')
    expect(presentation.detail).toContain('Round 9 does not exist')

    const fallback = presentError(new Error('ENOENT: no such file'))
    expect(fallback.message).toBe('Operazione non riuscita. Riprova.')
    expect(fallback.detail).toContain('ENOENT')
    expect(friendlyErrorCode('INTERNAL_ERROR')).toBe(
      'Operazione non riuscita. Riprova.'
    )
    expect(friendlyErrorCode('BACKUP_NOT_FOUND')).toBe('Copia di sicurezza non trovata.')
    expect(friendlyErrorCode('INVALID_BACKUP_NAME')).toBe('Copia di sicurezza non valida.')
  })
})

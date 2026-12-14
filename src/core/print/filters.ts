import type { Gender } from '../../shared/domain'
import type { PrintFilter } from '../../shared/print'

export {
  QUICK_ELO_BANDS,
  QUICK_OVER_LIMITS,
  QUICK_UNDER_LIMITS,
  type QuickEloBand
} from '../../shared/print'

export interface PrintFilterSubject {
  readonly gender: Gender | null
  readonly birthYear: number | null
  readonly elo: number | null
}

export interface NormalizedPrintFilter {
  readonly kind: PrintFilter['kind']
  readonly ageLimit?: number
  readonly eloMin?: number | null
  readonly eloMax?: number | null
}

/**
 * Year-category age used by the quick filters. A player born in the reference
 * year minus N is in the "Under N" category (FIDE-style year categories).
 */
export function ageFromReferenceYear(
  birthYear: number | null,
  referenceYear: number | null
): number | null {
  if (
    birthYear === null ||
    referenceYear === null ||
    !Number.isInteger(birthYear) ||
    !Number.isInteger(referenceYear)
  ) {
    return null
  }

  const age = referenceYear - birthYear
  return age < 0 ? null : age
}

export function ageGroupLabel(
  birthYear: number | null,
  referenceYear: number | null
): string {
  const age = ageFromReferenceYear(birthYear, referenceYear)

  if (age === null) {
    return '—'
  }

  if (age <= 8) return 'U8'
  if (age <= 10) return 'U10'
  if (age <= 12) return 'U12'
  if (age <= 14) return 'U14'
  if (age <= 16) return 'U16'
  if (age <= 18) return 'U18'
  if (age <= 20) return 'U20'
  if (age < 50) return 'Senior'
  if (age < 65) return 'Over 50'
  return 'Over 65'
}

export function matchesPrintFilter(
  subject: PrintFilterSubject,
  filter: PrintFilter,
  referenceYear: number | null
): boolean {
  if (filter.kind === 'ALL') {
    return true
  }

  if (filter.kind === 'FEMALE') {
    return subject.gender === 'F'
  }

  if (filter.kind === 'UNDER' || filter.kind === 'OVER') {
    const age = ageFromReferenceYear(subject.birthYear, referenceYear)
    const limit = filter.ageLimit

    if (age === null || limit === undefined) {
      return false
    }

    return filter.kind === 'UNDER' ? age <= limit : age >= limit
  }

  if (filter.kind === 'ELO_BAND') {
    if (subject.elo === null) {
      return false
    }

    if (filter.eloMin !== undefined && filter.eloMin !== null && subject.elo < filter.eloMin) {
      return false
    }

    if (filter.eloMax !== undefined && filter.eloMax !== null && subject.elo > filter.eloMax) {
      return false
    }

    return true
  }

  return true
}

export function describePrintFilter(
  filter: PrintFilter,
  _referenceYear: number | null = null
): string {
  switch (filter.kind) {
    case 'FEMALE':
      return 'Femminile'
    case 'UNDER':
      return filter.ageLimit === undefined
        ? 'Under'
        : `Under ${filter.ageLimit}`
    case 'OVER':
      return filter.ageLimit === undefined ? 'Over' : `Over ${filter.ageLimit}`
    case 'ELO_BAND': {
      const min = filter.eloMin ?? null
      const max = filter.eloMax ?? null

      if (min !== null && max !== null) {
        return `Elo ${min}–${max}`
      }

      if (min !== null) {
        return `Elo ≥ ${min}`
      }

      if (max !== null) {
        return `Elo ≤ ${max}`
      }

      return 'Fascia Elo'
    }
    case 'ALL':
    default:
      return 'Tutti i partecipanti'
  }
}

export function normalizePrintFilter(filter?: PrintFilter): PrintFilter {
  if (filter === undefined || filter.kind === 'ALL') {
    return { kind: 'ALL' }
  }

  if (filter.kind === 'FEMALE') {
    return { kind: 'FEMALE' }
  }

  if (filter.kind === 'UNDER' || filter.kind === 'OVER') {
    return { kind: filter.kind, ageLimit: filter.ageLimit }
  }

  return {
    kind: 'ELO_BAND',
    eloMin: filter.eloMin ?? null,
    eloMax: filter.eloMax ?? null
  }
}

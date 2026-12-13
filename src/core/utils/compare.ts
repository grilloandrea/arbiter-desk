import type { TitleCategory } from '../types'

const TITLE_ORDER: Readonly<Record<TitleCategory, number>> = {
  GM: 10,
  IM: 9,
  FM: 8,
  CM: 7,
  M: 6,
  CN: 5,
  '1N': 4,
  '2N': 3,
  '3N': 2,
  NC: 1
}

export function titleStrength(category: TitleCategory): number {
  return TITLE_ORDER[category]
}

/**
 * Locale-independent normalized name. Accents are stripped, whitespace is
 * collapsed and the result is lower-cased so sorting is deterministic across
 * machines.
 */
export function normalizeName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US')
    .trim()
    .replace(/\s+/g, ' ')
}

export function compareNames(
  first: { firstName: string; lastName: string },
  second: { firstName: string; lastName: string }
): number {
  const left = normalizeName(`${first.lastName} ${first.firstName}`)
  const right = normalizeName(`${second.lastName} ${second.firstName}`)

  return left < right ? -1 : left > right ? 1 : 0
}

export function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

import { GUIDE_SECTIONS } from './guideContent'
import type {
  GuideBlock,
  GuideSearchMatch,
  GuideSection
} from './guideTypes'

/**
 * Local, deterministic search for the offline manual.
 *
 * - No network, no fuzzy service, no dependency.
 * - Accents and typographic apostrophes are ignored, so "attivita" finds
 *   "Attività" and "all'italiana" matches "all’italiana".
 * - Every query token must be present (AND semantics), which keeps results
 *   precise when the organiser types more than one word.
 */
export function normalizeGuideText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
}

function blockTexts(block: GuideBlock): readonly string[] {
  switch (block.kind) {
    case 'paragraph':
      return [block.text]
    case 'steps':
    case 'bullets':
      return block.items
    case 'callout':
      return [block.title, block.text]
    case 'example':
      return [block.title, block.text]
    case 'keys':
      return [block.title, block.keys.join(' '), block.description]
  }
}

/** Plain text used by search and by the tests that guard empty sections. */
export function guideSectionText(section: GuideSection): string {
  return [
    section.title,
    section.summary,
    ...section.blocks.flatMap((block) => blockTexts(block))
  ].join(' ')
}

function countOccurrences(haystack: string, needle: string): number {
  if (needle === '') {
    return 0
  }

  let count = 0
  let index = haystack.indexOf(needle)

  while (index !== -1) {
    count += 1
    index = haystack.indexOf(needle, index + needle.length)
  }

  return count
}

function excerptFrom(chunks: readonly string[], tokens: readonly string[]): string {
  const normalized = chunks.map((chunk) => ({
    original: chunk.trim().replace(/\s+/g, ' '),
    searchable: normalizeGuideText(chunk)
  }))
  const chosen =
    normalized.find((chunk) =>
      tokens.some((token) => chunk.searchable.includes(token))
    ) ?? normalized[0]

  if (chosen === undefined || chosen.original === '') {
    return ''
  }

  const limit = 180

  if (chosen.original.length <= limit) {
    return chosen.original
  }

  const firstToken = tokens.find((token) => chosen.searchable.includes(token)) ?? ''
  const ratio =
    firstToken === ''
      ? 0
      : chosen.searchable.indexOf(firstToken) / Math.max(1, chosen.searchable.length)
  const approximate = Math.floor(ratio * chosen.original.length)
  const start = Math.max(0, approximate - 55)
  const end = Math.min(chosen.original.length, start + limit)
  const prefix = start === 0 ? '' : '…'
  const suffix = end === chosen.original.length ? '' : '…'

  return `${prefix}${chosen.original.slice(start, end).trim()}${suffix}`
}

/**
 * Return sections matching all query tokens, ordered by relevance and then by
 * the manual index. An empty query returns an empty list: the manual shows the
 * complete index until the organiser starts typing.
 */
export function searchGuide(
  query: string,
  sections: readonly GuideSection[] = GUIDE_SECTIONS
): readonly GuideSearchMatch[] {
  const tokens = normalizeGuideText(query).split(' ').filter((token) => token !== '')

  if (tokens.length === 0) {
    return []
  }

  const scored: { match: GuideSearchMatch; sectionIndex: number }[] = []

  sections.forEach((section, sectionIndex) => {
    const title = normalizeGuideText(section.title)
    const summary = normalizeGuideText(section.summary)
    const chunks = [
      section.summary,
      ...section.blocks.flatMap((block) => blockTexts(block))
    ]
    const body = normalizeGuideText(chunks.join(' '))
    const haystack = `${title} ${body}`

    if (!tokens.every((token) => haystack.includes(token))) {
      return
    }

    let score = 0
    let matchedTitle = false

    for (const token of tokens) {
      const titleHits = countOccurrences(title, token)

      if (titleHits > 0) {
        matchedTitle = true
        score += 12 + titleHits * 4
      }

      score += Math.min(4, countOccurrences(summary, token)) * 3

      for (const chunk of chunks) {
        score += Math.min(3, countOccurrences(normalizeGuideText(chunk), token))
      }
    }

    const phrase = tokens.join(' ')

    if (title.includes(phrase)) {
      score += 10
    }

    if (haystack.includes(phrase)) {
      score += 4
    }

    if (title.startsWith(tokens[0] ?? '')) {
      score += 3
    }

    scored.push({
      match: {
        section,
        score,
        matchedTitle,
        excerpt: excerptFrom(chunks, tokens)
      },
      sectionIndex
    })
  })

  return scored
    .sort((left, right) => right.match.score - left.match.score || left.sectionIndex - right.sectionIndex)
    .map((entry) => entry.match)
}

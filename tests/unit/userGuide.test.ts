import { describe, expect, it } from 'vitest'
import {
  GUIDE_INDEX,
  GUIDE_SECTIONS,
  GUIDE_SECTION_IDS,
  guideSectionText,
  normalizeGuideText,
  searchGuide,
  type GuideBlock
} from '../../src/renderer/src/lib/guide'

function assertText(value: string, label: string): void {
  expect(value.trim(), label).not.toBe('')
}

function assertBlock(block: GuideBlock, label: string): void {
  switch (block.kind) {
    case 'paragraph':
      assertText(block.text, `${label} paragraph`)
      return
    case 'steps':
    case 'bullets':
      expect(block.items.length, `${label} list`).toBeGreaterThan(0)
      block.items.forEach((item, index) => assertText(item, `${label} item ${index}`))
      return
    case 'callout':
      assertText(block.title, `${label} callout title`)
      assertText(block.text, `${label} callout text`)
      return
    case 'example':
      assertText(block.title, `${label} example title`)
      assertText(block.text, `${label} example text`)
      return
    case 'keys':
      assertText(block.title, `${label} keys title`)
      assertText(block.description, `${label} keys description`)
      expect(block.keys.length, `${label} keys`).toBeGreaterThan(0)
      block.keys.forEach((key, index) => assertText(key, `${label} key ${index}`))
      return
  }
}

function sectionIds(query: string): string[] {
  return searchGuide(query).map((match) => match.section.id)
}

describe('offline user guide content', () => {
  it('has thirteen unique section ids in the declared order', () => {
    const ids = GUIDE_SECTIONS.map((section) => section.id)

    expect(ids).toHaveLength(13)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual([...GUIDE_SECTION_IDS])
  })

  it('exposes a complete, ordered index that matches the sections', () => {
    expect(GUIDE_INDEX.map((entry) => entry.id)).toEqual(
      GUIDE_SECTIONS.map((section) => section.id)
    )

    for (const [index, entry] of GUIDE_INDEX.entries()) {
      const section = GUIDE_SECTIONS[index]

      expect(section).toBeDefined()
      expect(entry.id).toBe(section?.id)
      expect(entry.title).toBe(section?.title)
      expect(entry.summary).toBe(section?.summary)
    }
  })

  it('has no empty section, summary, block or list entry', () => {
    for (const section of GUIDE_SECTIONS) {
      assertText(section.title, `${section.id} title`)
      assertText(section.summary, `${section.id} summary`)
      expect(section.blocks.length, `${section.id} blocks`).toBeGreaterThan(0)

      for (const [index, block] of section.blocks.entries()) {
        assertBlock(block, `${section.id} block ${index}`)
      }
    }
  })

  it('keeps a paragraph and both callout tones in every section', () => {
    for (const section of GUIDE_SECTIONS) {
      const kinds = new Set(section.blocks.map((block) => block.kind))
      const tones = new Set(
        section.blocks
          .filter((block) => block.kind === 'callout')
          .map((block) => block.tone)
      )

      expect(kinds.has('paragraph'), `${section.id} paragraph`).toBe(true)
      expect(tones.has('when'), `${section.id} when callout`).toBe(true)
      expect(tones.has('warning'), `${section.id} warning callout`).toBe(true)
    }
  })

  it('contains every supported block type, including examples and keyboard badges', () => {
    const kinds = new Set(GUIDE_SECTIONS.flatMap((section) => section.blocks.map((block) => block.kind)))

    expect(kinds).toEqual(
      new Set(['paragraph', 'steps', 'bullets', 'callout', 'example', 'keys'])
    )

    const examples = GUIDE_SECTIONS.flatMap((section) =>
      section.blocks.filter((block) => block.kind === 'example')
    )
    const keyBlocks = GUIDE_SECTIONS.flatMap((section) =>
      section.blocks.filter((block) => block.kind === 'keys')
    )

    expect(examples.length).toBeGreaterThanOrEqual(10)
    expect(keyBlocks.map((block) => block.keys)).toEqual(
      expect.arrayContaining([
        expect.arrayContaining(['1', '2', '=', '0', 'F', '↑', '↓']),
        expect.arrayContaining(['F11', 'Esc']),
        expect.arrayContaining(['Invio', 'Esc']),
        expect.arrayContaining(['F1', 'Esc'])
      ])
    )
  })

  it('builds searchable text without leaking placeholder values', () => {
    for (const section of GUIDE_SECTIONS) {
      const text = guideSectionText(section)

      assertText(text, `${section.id} search text`)
      expect(text).not.toContain('TODO')
      expect(text).not.toContain('lorem ipsum')
      expect(text).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i)
    }
  })
})

describe('offline user guide search', () => {
  it('normalises accents, apostrophes and dashes', () => {
    expect(normalizeGuideText('Attività all’italiana')).toBe("attivita all'italiana")
    expect(normalizeGuideText('  Under  18  ')).toBe('under 18')
    expect(normalizeGuideText('1–0')).toBe('1-0')
  })

  it('returns an empty result for an empty query', () => {
    expect(searchGuide('')).toEqual([])
    expect(searchGuide('   ')).toEqual([])
  })

  it('finds sections by title and by body text', () => {
    expect(sectionIds('Proiettore')).toContain('projector')
    expect(sectionIds('Buchholz')).toContain('standings')
    expect(sectionIds('forfait')).toContain('results')
    expect(sectionIds('copia di sicurezza')).toContain('backup')
    expect(sectionIds('F11')).toContain('projector')
    expect(sectionIds('Invio')).toContain('players')
    expect(sectionIds('attivita')).toContain('backup')
  })

  it('requires every query token to be present', () => {
    expect(sectionIds('proiettore schermo')).toContain('projector')
    expect(sectionIds('proiettore ingrediente-inventato')).toEqual([])
  })

  it('orders a title match before body-only matches and returns excerpts', () => {
    const matches = searchGuide('Proiettore')

    expect(matches.length).toBeGreaterThan(0)
    expect(matches[0]?.section.id).toBe('projector')
    expect(matches[0]?.matchedTitle).toBe(true)

    for (const match of matches) {
      expect(match.score).toBeGreaterThan(0)
      expect(match.excerpt.trim()).not.toBe('')
    }
  })

  it('does not return unrelated sections for a missing term', () => {
    expect(sectionIds('termine-inventato-senza-riscontro')).toEqual([])
  })
})

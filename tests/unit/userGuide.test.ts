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

function guideText(sectionId: string): string {
  const section = GUIDE_SECTIONS.find((entry) => entry.id === sectionId)

  expect(section, `missing guide section ${sectionId}`).toBeDefined()

  return guideSectionText(section!)
}

const fullGuideText = GUIDE_SECTIONS.map((section) => guideSectionText(section)).join(' ')

describe('offline user guide content', () => {
  it('has thirteen unique section ids in the declared order', () => {
    const ids = GUIDE_SECTIONS.map((section) => section.id)

    expect(ids).toHaveLength(13)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toEqual([...GUIDE_SECTION_IDS])
  })

  it('covers every requested manual topic in the ordered index', () => {
    expect(GUIDE_INDEX.map((entry) => entry.id)).toEqual([
      'welcome',
      'first-start',
      'settings',
      'players-teams',
      'rounds',
      'pairings',
      'results',
      'reopen',
      'standings',
      'projector',
      'print',
      'security',
      'faq'
    ])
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

  it('mentions the real labels of the admin screens and dialogs', () => {
    const labels = [
      'Turni',
      'Classifica',
      'Iscritti',
      'Squadre',
      'Importa',
      'Copie di sicurezza',
      'Attività',
      'Impostazioni',
      'Nuovo torneo',
      'Apri torneo…',
      'Crea torneo',
      'Attiva torneo',
      'Concludi torneo',
      'Riapri torneo',
      'Genera turno',
      'Pubblica abbinamenti',
      'Concludi turno',
      'Riapri turno',
      'Modifica abbinamenti',
      'Inserimento rapido',
      'Nuovo iscritto',
      'Nuova squadra',
      'Salva formazione',
      'Prendi visione',
      'Proiettore',
      'Apri proiettore',
      'Stampe e PDF',
      'Esporta PDF…',
      'Crea copia di sicurezza',
      'Ripristina',
      'Elimina',
      'Esporta torneo',
      'Esporta JSON',
      'Rimuovi dai recenti',
      'Torna all’indice completo',
      'Manuale utente',
      'Info tecniche'
    ]

    for (const label of labels) {
      expect(fullGuideText, `guide label: ${label}`).toContain(label)
    }
  })

  it('explains the offline security model and the backup workflow', () => {
    const security = normalizeGuideText(guideText('security'))
    const welcome = normalizeGuideText(guideText('welcome'))

    expect(welcome).toContain('completamente offline')
    expect(security).toContain('100% offline')
    expect(security).toContain('non invia dati a servizi esterni')
    expect(security).toContain('copie di sicurezza')
    expect(security).toContain('backups')
    expect(security).toContain('registro in sola lettura')
  })

  it('states the certification limits and never claims certification or full compliance', () => {
    const text = normalizeGuideText(fullGuideText)

    expect(text).toContain('non e certificato fide dutch c.04.3')
    expect(text).toContain('non implementa completamente il regolamento fide c.07 2026')

    const sentences = text.split(/[.!?]+/)
    const certificationSentences = sentences.filter((sentence) =>
      /\bcertificat|\bconforme\b|\bconformi\b/.test(sentence)
    )

    expect(certificationSentences.length).toBeGreaterThan(0)

    for (const sentence of certificationSentences) {
      expect(sentence, `certification claim: ${sentence}`).toMatch(/non e certificato/)
    }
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
    expect(sectionIds('copia di sicurezza')).toContain('security')
    expect(sectionIds('F11')).toContain('projector')
    expect(sectionIds('Invio')).toContain('players-teams')
    expect(sectionIds('attivita')).toContain('security')
    expect(sectionIds('FAQ')).toContain('faq')
    expect(sectionIds('Riapri turno')).toContain('reopen')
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

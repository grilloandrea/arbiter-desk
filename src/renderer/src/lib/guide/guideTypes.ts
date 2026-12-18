/**
 * Types for the built-in, offline user guide.
 *
 * The content is plain data so it can be searched, tested and rendered without
 * Electron, IPC or network access. The guide never reads tournament data: it
 * only describes the screens and rules that are already available in the app.
 */

export const GUIDE_SECTION_IDS = [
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
] as const

export type GuideSectionId = (typeof GUIDE_SECTION_IDS)[number]

export interface GuideParagraphBlock {
  readonly kind: 'paragraph'
  readonly text: string
}

export interface GuideStepsBlock {
  readonly kind: 'steps'
  readonly items: readonly string[]
}

export interface GuideBulletsBlock {
  readonly kind: 'bullets'
  readonly items: readonly string[]
}

export interface GuideCalloutBlock {
  readonly kind: 'callout'
  readonly tone: 'when' | 'warning'
  readonly title: string
  readonly text: string
}

export interface GuideExampleBlock {
  readonly kind: 'example'
  readonly title: string
  readonly text: string
}

/**
 * Keyboard hints are kept as data, not JSX, so the same content can be shown
 * as <kbd> badges in the admin window and checked by the unit tests.
 */
export interface GuideKeysBlock {
  readonly kind: 'keys'
  readonly title: string
  readonly keys: readonly string[]
  readonly description: string
}

export type GuideBlock =
  | GuideParagraphBlock
  | GuideStepsBlock
  | GuideBulletsBlock
  | GuideCalloutBlock
  | GuideExampleBlock
  | GuideKeysBlock

export interface GuideSection {
  readonly id: GuideSectionId
  readonly title: string
  readonly summary: string
  readonly blocks: readonly GuideBlock[]
}

export interface GuideIndexEntry {
  readonly id: GuideSectionId
  readonly title: string
  readonly summary: string
}

export interface GuideSearchMatch {
  readonly section: GuideSection
  readonly score: number
  readonly matchedTitle: boolean
  readonly excerpt: string
}

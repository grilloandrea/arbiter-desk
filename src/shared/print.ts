/**
 * Shared print/PDF contracts. They describe immutable, serialisable document
 * models built in Main and rendered by the dedicated hidden print window.
 * Keep this module free of Electron, Node and database imports.
 */
import type {
  GameResult,
  Gender,
  MatchByeType,
  PairingSystem,
  RoundStatus,
  TieBreakCode,
  TitleCategory,
  TournamentMode,
  TournamentStatus
} from './domain'

export type PrintDocumentKind =
  | 'ROSTER'
  | 'PAIRINGS'
  | 'SCORESHEETS'
  | 'STANDINGS'
  | 'CROSSTABLE'

export type PrintFilterKind = 'ALL' | 'FEMALE' | 'UNDER' | 'OVER' | 'ELO_BAND'

export interface PrintFilter {
  readonly kind: PrintFilterKind
  /** Inclusive year-category limit: age = categoryReferenceYear - birthYear. */
  readonly ageLimit?: number
  readonly eloMin?: number | null
  readonly eloMax?: number | null
}

export const ALL_PRINT_FILTER: PrintFilter = Object.freeze({ kind: 'ALL' })

export interface PrintRequest {
  readonly kind: PrintDocumentKind
  /** Required for pairings/score sheets; otherwise ignored. */
  readonly roundNumber?: number | null
  readonly filter?: PrintFilter
}

export interface PdfExportResult {
  readonly filePath: string
  readonly bytes: number
  readonly kind: PrintDocumentKind
}

export interface PrintReadyDiagnostics {
  /** 1-based page numbers whose captured layout overflows the A4 sheet. */
  readonly overflowPages: readonly number[]
}

export interface PrintDocumentMeta {
  readonly kind: PrintDocumentKind
  readonly tournamentName: string
  readonly mode: TournamentMode
  readonly pairingSystem: PairingSystem
  readonly tournamentStatus: TournamentStatus
  readonly boardsPerTeam: number
  readonly tieBreaks: readonly TieBreakCode[]
  readonly categoryReferenceYear: number | null
  readonly roundNumber: number | null
  readonly roundStatus: RoundStatus | null
  readonly throughRound: number | null
  readonly filter: PrintFilter
  readonly filterLabel: string | null
  readonly generatedAt: string
  readonly engineNote: string
}

export interface PrintRosterRow {
  readonly tpn: number | null
  readonly name: string
  readonly titleCategory: TitleCategory
  readonly federation: string
  readonly elo: number | null
  readonly eloSource: 'FIDE' | 'FSI' | null
  readonly teamName: string | null
  readonly club: string | null
  readonly ageGroup: string
  readonly birthYear: number | null
  readonly gender: Gender
  readonly isActive: boolean
  readonly isWithdrawn: boolean
  readonly teamTpn: number | null
  readonly rosterOrder: number | null
}

export interface PrintRosterPage {
  readonly pageNumber: number
  readonly totalPages: number
  readonly rows: readonly PrintRosterRow[]
}

export interface PrintRosterDocument {
  readonly kind: 'ROSTER'
  readonly landscape: false
  readonly meta: PrintDocumentMeta
  readonly totalRows: number
  readonly pages: readonly PrintRosterPage[]
}

export interface PrintPairingGame {
  readonly boardNumber: number
  readonly whiteName: string | null
  readonly blackName: string | null
  readonly result: GameResult
}

export interface PrintPairingMatch {
  readonly tableNumber: number
  readonly whiteName: string
  readonly blackName: string | null
  readonly byeType: MatchByeType
  readonly result: GameResult | null
  readonly games: readonly PrintPairingGame[]
  readonly whiteMatchPointsX2: number
  readonly blackMatchPointsX2: number
  readonly whiteBoardPointsX2: number
  readonly blackBoardPointsX2: number
  readonly isManual: boolean
}

export interface PrintPairingsPage {
  readonly pageNumber: number
  readonly totalPages: number
  readonly matches: readonly PrintPairingMatch[]
}

export interface PrintPairingsDocument {
  readonly kind: 'PAIRINGS'
  readonly landscape: false
  readonly meta: PrintDocumentMeta
  readonly pages: readonly PrintPairingsPage[]
}

export interface PrintScoreSheetBoard {
  readonly boardNumber: number
  readonly whiteName: string | null
  readonly blackName: string | null
}

export interface PrintScoreSheetCard {
  readonly tableNumber: number
  readonly roundNumber: number
  readonly whiteName: string
  readonly blackName: string | null
  readonly byeType: MatchByeType
  readonly isTeam: boolean
  readonly boards: readonly PrintScoreSheetBoard[]
}

export interface PrintScoreSheetsPage {
  readonly pageNumber: number
  readonly totalPages: number
  readonly cards: readonly PrintScoreSheetCard[]
}

export interface PrintScoreSheetsDocument {
  readonly kind: 'SCORESHEETS'
  readonly landscape: false
  readonly meta: PrintDocumentMeta
  readonly pages: readonly PrintScoreSheetsPage[]
}

export interface PrintStandingTieBreak {
  readonly code: TieBreakCode
  readonly value: number | null
  readonly scale: 1 | 2 | 4
  readonly applicable: boolean
}

export interface PrintStandingRow {
  readonly entityId: string
  readonly absolutePosition: number
  readonly absoluteRank: number
  readonly exAequo: boolean
  readonly filterPosition: number | null
  readonly tpn: number
  readonly name: string
  readonly scoreX2: number
  readonly gamePointsX2: number
  readonly matchPointsX2: number | null
  readonly wins: number
  readonly draws: number
  readonly losses: number
  readonly tieBreaks: readonly PrintStandingTieBreak[]
}

export interface PrintStandingsPage {
  readonly pageNumber: number
  readonly totalPages: number
  readonly rows: readonly PrintStandingRow[]
}

export interface PrintStandingsDocument {
  readonly kind: 'STANDINGS'
  readonly landscape: false
  readonly meta: PrintDocumentMeta
  readonly filter: PrintFilter
  readonly filterLabel: string
  readonly totalParticipants: number
  readonly pages: readonly PrintStandingsPage[]
}

export interface PrintCrosstableParticipant {
  readonly entityId: string
  readonly tpn: number
  readonly name: string
  readonly rank: number | null
  readonly position: number | null
}

export interface PrintCrosstableEncounter {
  readonly roundNumber: number
  readonly color: 'W' | 'B' | 'HOME' | 'AWAY' | null
  readonly resultLabel: string
  readonly detail: string | null
  readonly pending: boolean
}

export interface PrintCrosstableCell {
  readonly encounters: readonly PrintCrosstableEncounter[]
}

export interface PrintCrosstableRow {
  readonly participant: PrintCrosstableParticipant
  readonly cells: readonly (PrintCrosstableCell | null)[]
}

export interface PrintCrosstablePage {
  readonly pageNumber: number
  readonly totalPages: number
  readonly columnPage: number
  readonly columnPages: number
  readonly rowPage: number
  readonly rowPages: number
  readonly columns: readonly PrintCrosstableParticipant[]
  readonly rows: readonly PrintCrosstableRow[]
}

export interface PrintCrosstableDocument {
  readonly kind: 'CROSSTABLE'
  readonly landscape: true
  readonly meta: PrintDocumentMeta
  readonly participants: readonly PrintCrosstableParticipant[]
  readonly pages: readonly PrintCrosstablePage[]
}

export type PrintDocument =
  | PrintRosterDocument
  | PrintPairingsDocument
  | PrintScoreSheetsDocument
  | PrintStandingsDocument
  | PrintCrosstableDocument

export const PRINT_DOCUMENT_LABELS: Readonly<Record<PrintDocumentKind, string>> = {
  ROSTER: 'Lista Iscritti',
  PAIRINGS: 'Abbinamenti del Turno',
  SCORESHEETS: 'Segnapunti ritagliabili',
  STANDINGS: 'Classifica Finale',
  CROSSTABLE: 'Tabellone Incrociato'
}

export const QUICK_UNDER_LIMITS: readonly number[] = [8, 10, 12, 14, 16, 18, 20]
export const QUICK_OVER_LIMITS: readonly number[] = [40, 50, 65]
export interface QuickEloBand {
  readonly label: string
  readonly eloMin: number | null
  readonly eloMax: number | null
}
export const QUICK_ELO_BANDS: readonly QuickEloBand[] = [
  { label: 'Elo < 1400', eloMin: null, eloMax: 1399 },
  { label: 'Elo 1400–1799', eloMin: 1400, eloMax: 1799 },
  { label: 'Elo 1800–2099', eloMin: 1800, eloMax: 2099 },
  { label: 'Elo 2100–2399', eloMin: 2100, eloMax: 2399 },
  { label: 'Elo ≥ 2400', eloMin: 2400, eloMax: null }
]

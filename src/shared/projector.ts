/**
 * Shared projector contracts. The projector window is read-only: these types
 * describe the display read model, the admin-selected view state and the
 * synchronisation events.
 */
import type {
  PairingSystem,
  RoundMatchView,
  RoundStatus,
  StandingRowView,
  TieBreakCode,
  TournamentMode,
  TournamentStatus,
  TournamentUpdateScope,
  TournamentUpdatedEvent
} from './domain'
import type { PrintFilter } from './print'

export type ProjectorView = 'PAIRINGS' | 'STANDINGS'

export type ProjectorTheme = 'dark' | 'light'

export type ProjectorScope = 'TOURNAMENT' | 'PAIRINGS' | 'STANDINGS'

export interface ProjectorBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface ProjectorSelectionUpdate {
  readonly view?: ProjectorView
  readonly roundNumber?: number | null
  readonly filter?: PrintFilter
}

export interface ProjectorUpdateInput extends ProjectorSelectionUpdate {
  readonly theme?: ProjectorTheme
  readonly autoScroll?: boolean
  readonly autoScrollSpeed?: number
  readonly fullscreen?: boolean
  readonly displayId?: number | null
}

export interface ProjectorPublicState {
  readonly view: ProjectorView
  readonly roundNumber: number | null
  readonly filter: PrintFilter
  readonly filterLabel: string
  readonly theme: ProjectorTheme
  readonly autoScroll: boolean
  readonly autoScrollSpeed: number
  readonly fullscreen: boolean
  readonly displayId: number | null
}

export interface ProjectorDisplayInfo {
  readonly id: number
  readonly label: string
  readonly primary: boolean
  readonly width: number
  readonly height: number
}

export interface ProjectorAdminState {
  readonly open: boolean
  readonly state: ProjectorPublicState
  readonly displays: readonly ProjectorDisplayInfo[]
  readonly bounds: ProjectorBounds | null
}

export interface ProjectorSnapshotRequest {
  readonly scopes?: readonly ProjectorScope[]
}

export interface ProjectorTournamentView {
  readonly id: string
  readonly name: string
  readonly mode: TournamentMode
  readonly pairingSystem: PairingSystem
  readonly status: TournamentStatus
  readonly revision: number
  readonly boardsPerTeam: number
  readonly totalRounds: number
  readonly tieBreaks: readonly TieBreakCode[]
  readonly categoryReferenceYear: number | null
  readonly updatedAt: string
}

export interface ProjectorRoundOverview {
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly matchCount: number
  readonly pendingCount: number
}

export interface ProjectorPairingsView {
  readonly roundNumber: number
  readonly status: RoundStatus
  readonly generatedAt: string | null
  readonly publishedAt: string | null
  readonly completedAt: string | null
  readonly pendingCount: number
  readonly matches: readonly RoundMatchView[]
}

export interface ProjectorStandingRowView extends StandingRowView {
  /** Sequential position inside the active filter; official rank stays absolute. */
  readonly filterPosition: number | null
}

export interface ProjectorStandingsView {
  readonly throughRound: number | null
  readonly filter: PrintFilter
  readonly filterLabel: string
  readonly totalParticipants: number
  readonly rows: readonly ProjectorStandingRowView[]
  readonly warnings: readonly { readonly code: string; readonly message: string }[]
}

/**
 * Full snapshots contain every data field. Partial reloads always include the
 * revision and public state, and only the requested data scopes.
 */
export interface ProjectorSnapshot {
  readonly tournamentId: string | null
  readonly revision: number
  readonly state: ProjectorPublicState
  readonly tournament?: ProjectorTournamentView | null
  readonly rounds?: readonly ProjectorRoundOverview[]
  readonly pairings?: ProjectorPairingsView | null
  readonly standings?: ProjectorStandingsView | null
}

export interface ProjectorUpdatedEvent {
  readonly kind: 'STATE' | 'WINDOW'
  readonly open: boolean
  readonly state: ProjectorPublicState
}

/**
 * Maps a committed tournament event to the projector scopes that actually
 * changed. `null` means a full snapshot reload is required.
 */
export function projectorScopesForEvent(
  event: TournamentUpdatedEvent
): readonly ProjectorScope[] | null {
  if (event.reason === 'CLOSED' || event.scope === 'RESTORE') {
    return null
  }

  if (event.scope === 'BACKUP' || event.scope === 'EXPORT') {
    return []
  }

  if (event.scope === 'PLAYERS' || event.scope === 'TEAMS' || event.scope === 'IMPORT') {
    return ['PAIRINGS', 'STANDINGS']
  }

  if (event.scope === 'STATUS') {
    return ['TOURNAMENT']
  }

  if (event.scope === 'SETTINGS') {
    return ['TOURNAMENT', 'STANDINGS']
  }

  if (event.scope === 'ROUNDS') {
    return ['TOURNAMENT', 'PAIRINGS', 'STANDINGS']
  }

  return ['TOURNAMENT', 'PAIRINGS', 'STANDINGS']
}

export type ProjectorUpdateScope = TournamentUpdateScope

/**
 * Small helper shared by Main and tests: whether a committed event should
 * trigger a reload in a projector window currently showing `snapshot`.
 */
export function projectorEventNeedsReload(
  event: TournamentUpdatedEvent,
  snapshot: { readonly tournamentId: string | null; readonly revision: number } | null
): 'FULL' | 'PARTIAL' | 'NONE' | 'IGNORE' {
  if (event.reason === 'CLOSED') {
    return 'FULL'
  }

  if (snapshot === null || snapshot.tournamentId !== event.tournamentId) {
    return 'FULL'
  }

  if (event.revision <= snapshot.revision) {
    return 'IGNORE'
  }

  const scopes = projectorScopesForEvent(event)

  if (scopes === null) {
    return 'FULL'
  }

  return scopes.length === 0 ? 'NONE' : 'PARTIAL'
}

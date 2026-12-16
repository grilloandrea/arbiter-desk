import type {
  DraftPairingInput,
  MatchByeType,
  RoundMatchView,
  RoundParticipantView
} from '../../../shared/domain'

export interface DraftPairingRow {
  readonly tableNumber: number
  readonly byeType: MatchByeType
  readonly whiteEntityId: string | null
  readonly blackEntityId: string | null
}

export type DraftPairingIssueCode =
  | 'MISSING_SELECTION'
  | 'MISSING_BYE_PARTICIPANT'
  | 'SELF_PAIRING'
  | 'DUPLICATE_PARTICIPANT'

export interface DraftPairingIssue {
  readonly code: DraftPairingIssueCode
  readonly message: string
  readonly tableNumber: number | null
}

export type DraftPairingValidation =
  | { readonly ok: true; readonly pairings: readonly DraftPairingInput[] }
  | { readonly ok: false; readonly issue: DraftPairingIssue }

function cleanId(value: string | null): string | null {
  if (value === null) {
    return null
  }

  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function fail(
  code: DraftPairingIssueCode,
  message: string,
  tableNumber: number
): DraftPairingValidation {
  return { ok: false, issue: { code, message, tableNumber } }
}

/**
 * Keeps every row, its table number and its bye type intact. Bye rows never
 * carry an opponent; ordering is deterministic by table number.
 */
export function normalizeDraftRows(
  rows: readonly DraftPairingRow[]
): DraftPairingRow[] {
  return [...rows]
    .map((row) => ({
      tableNumber: row.tableNumber,
      byeType: row.byeType,
      whiteEntityId: cleanId(row.whiteEntityId),
      blackEntityId: row.byeType === 'NONE' ? cleanId(row.blackEntityId) : null
    }))
    .sort((left, right) => left.tableNumber - right.tableNumber)
}

export function draftRowsFromMatches(
  matches: readonly RoundMatchView[]
): DraftPairingRow[] {
  return normalizeDraftRows(
    matches.map((match) => ({
      tableNumber: match.tableNumber,
      byeType: match.byeType,
      whiteEntityId: match.whiteEntityId,
      blackEntityId: match.blackEntityId
    }))
  )
}

export function updateDraftRowSelection(
  rows: readonly DraftPairingRow[],
  tableNumber: number,
  selection: {
    readonly whiteEntityId?: string | null
    readonly blackEntityId?: string | null
  }
): DraftPairingRow[] {
  return normalizeDraftRows(
    rows.map((row) => {
      if (row.tableNumber !== tableNumber) {
        return row
      }

      if (row.byeType !== 'NONE') {
        return {
          ...row,
          whiteEntityId:
            selection.whiteEntityId === undefined
              ? row.whiteEntityId
              : selection.whiteEntityId,
          blackEntityId: null
        }
      }

      return {
        ...row,
        ...(selection.whiteEntityId === undefined
          ? {}
          : { whiteEntityId: selection.whiteEntityId }),
        ...(selection.blackEntityId === undefined
          ? {}
          : { blackEntityId: selection.blackEntityId })
      }
    })
  )
}

/**
 * Local structural validation before submitting the whole draft. Backend
 * validation remains authoritative; rematches and colour issues are warnings
 * produced after saving, never local blockers.
 */
export function validateDraftRows(
  rows: readonly DraftPairingRow[]
): DraftPairingValidation {
  const pairings: DraftPairingInput[] = []
  const seen = new Map<string, number>()

  for (const row of normalizeDraftRows(rows)) {
    if (row.byeType !== 'NONE') {
      if (row.whiteEntityId === null) {
        return fail(
          'MISSING_BYE_PARTICIPANT',
          `Tavolo ${row.tableNumber}: seleziona il partecipante a riposo.`,
          row.tableNumber
        )
      }

      const previousTable = seen.get(row.whiteEntityId)

      if (previousTable !== undefined) {
        return fail(
          'DUPLICATE_PARTICIPANT',
          `Tavolo ${row.tableNumber}: il partecipante compare già al tavolo ${previousTable}.`,
          row.tableNumber
        )
      }

      seen.set(row.whiteEntityId, row.tableNumber)
      pairings.push({
        tableNumber: row.tableNumber,
        whiteEntityId: row.whiteEntityId,
        blackEntityId: null,
        byeType: row.byeType
      })
      continue
    }

    if (row.whiteEntityId === null || row.blackEntityId === null) {
      return fail(
        'MISSING_SELECTION',
        `Tavolo ${row.tableNumber}: seleziona Bianco/Casa e Nero/Ospite.`,
        row.tableNumber
      )
    }

    if (row.whiteEntityId === row.blackEntityId) {
      return fail(
        'SELF_PAIRING',
        `Tavolo ${row.tableNumber}: un partecipante non può affrontare sé stesso.`,
        row.tableNumber
      )
    }

    const whitePreviousTable = seen.get(row.whiteEntityId)

    if (whitePreviousTable !== undefined) {
      return fail(
        'DUPLICATE_PARTICIPANT',
        `Tavolo ${row.tableNumber}: il partecipante compare già al tavolo ${whitePreviousTable}.`,
        row.tableNumber
      )
    }

    seen.set(row.whiteEntityId, row.tableNumber)

    const blackPreviousTable = seen.get(row.blackEntityId)

    if (blackPreviousTable !== undefined) {
      return fail(
        'DUPLICATE_PARTICIPANT',
        `Tavolo ${row.tableNumber}: il partecipante compare già al tavolo ${blackPreviousTable}.`,
        row.tableNumber
      )
    }

    seen.set(row.blackEntityId, row.tableNumber)
    pairings.push({
      tableNumber: row.tableNumber,
      whiteEntityId: row.whiteEntityId,
      blackEntityId: row.blackEntityId,
      byeType: 'NONE'
    })
  }

  return { ok: true, pairings }
}

/**
 * Available participants for ordinary matches and non-requested bye rows.
 * Requested byes are the exception: the service requires a participant paused
 * for that round, so only paused participants are offered for that bye type.
 */
export function eligibleDraftParticipants(
  participants: readonly RoundParticipantView[],
  roundNumber: number,
  byeType: MatchByeType = 'NONE'
): RoundParticipantView[] {
  const requiresPause = byeType === 'REQUESTED_BYE'

  return participants
    .filter((participant) => {
      if (!participant.isActive || participant.isWithdrawn) {
        return false
      }

      if (participant.entryRound > roundNumber) {
        return false
      }

      const paused = participant.pausedRounds.includes(roundNumber)
      return requiresPause ? paused : !paused
    })
    .sort((left, right) => {
      const leftTpn = left.tpn ?? Number.MAX_SAFE_INTEGER
      const rightTpn = right.tpn ?? Number.MAX_SAFE_INTEGER

      if (leftTpn !== rightTpn) {
        return leftTpn - rightTpn
      }

      return left.displayName.localeCompare(right.displayName, 'it')
    })
}

/** Option label with TPN and display name; opaque participant ids stay out of the UI. */
export function draftParticipantLabel(
  participant: Pick<RoundParticipantView, 'tpn' | 'displayName'>
): string {
  return `${participant.tpn ?? '—'} · ${participant.displayName}`
}

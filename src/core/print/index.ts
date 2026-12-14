import type {
  PrintDocument,
  PrintFilter,
  PrintRequest
} from '../../shared/print'
import { ALL_PRINT_FILTER } from '../../shared/print'
import { buildCrosstableDocument } from './crosstable'
import { buildPairingsDocument } from './pairings'
import { buildRosterDocument } from './roster'
import { buildScoreSheetsDocument } from './scoresheets'
import { buildStandingsDocument } from './standings'
import type { PrintSource } from './types'

export * from './types'
export * from './filters'
export * from './standingsSource'
export * from './roster'
export * from './pairings'
export * from './scoresheets'
export * from './standings'
export * from './crosstable'
export * from './naming'

export function buildPrintDocument(
  source: PrintSource,
  request: PrintRequest
): PrintDocument {
  const filter: PrintFilter = request.filter ?? ALL_PRINT_FILTER

  switch (request.kind) {
    case 'ROSTER':
      return buildRosterDocument(source, filter)
    case 'PAIRINGS':
      return buildPairingsDocument(source, request.roundNumber)
    case 'SCORESHEETS':
      return buildScoreSheetsDocument(source, request.roundNumber)
    case 'STANDINGS':
      return buildStandingsDocument(source, filter)
    case 'CROSSTABLE':
      return buildCrosstableDocument(source)
    default:
      throw new Error(`Unknown print document kind: ${String(request.kind)}`)
  }
}

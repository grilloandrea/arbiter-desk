import type {
  AuditEntryView,
  DuplicateStrategy,
  GameResult,
  InitialRankingRule,
  MatchByeType,
  RoundStatus,
  TieBreakCode,
  TournamentStatus
} from '../../../shared/domain'

/**
 * Shared presentation vocabulary for the renderer. These helpers only translate
 * persisted enum values into natural Italian labels: no domain value, payload or
 * validation rule is changed here.
 */

const TOURNAMENT_STATUS: Readonly<Record<TournamentStatus, string>> = {
  SETUP: 'Preparazione',
  ACTIVE: 'In corso',
  COMPLETED: 'Concluso'
}

const ROUND_STATUS: Readonly<Record<RoundStatus, string>> = {
  DRAFT: 'Bozza',
  PUBLISHED: 'Pubblicato',
  COMPLETED: 'Concluso'
}

const BYE_TYPE: Readonly<Record<MatchByeType, string>> = {
  NONE: '',
  PAIRING_BYE: 'Riposo (BYE)',
  REQUESTED_BYE: 'Riposo richiesto',
  SCHEDULED_BYE: 'Riposo da calendario',
  FORFEIT: 'Forfait'
}

const INITIAL_RANKING: Readonly<Record<InitialRankingRule, string>> = {
  FIDE_FSI: 'Elo FIDE, poi FSI',
  FSI_FIDE: 'Elo FSI, poi FIDE',
  FIDE_FIRST: 'Accreditati FIDE per primi',
  MANUAL: 'Ordine manuale',
  RANDOM: 'Ordine casuale'
}

const DUPLICATE_STRATEGY: Readonly<Record<DuplicateStrategy, string>> = {
  SKIP: 'Ignora i duplicati',
  UPDATE: 'Aggiorna gli esistenti',
  CREATE: 'Crea comunque'
}

const BACKUP_REASON: Readonly<Record<string, string>> = {
  MANUAL: 'Manuale',
  MASS_IMPORT: 'Importazione iscritti',
  ROUND_GENERATION: 'Generazione turno',
  RETROACTIVE_CORRECTION: 'Correzione risultati',
  RESTORE: 'Ripristino',
  DESTRUCTIVE_OPERATION: 'Eliminazione',
  BEFORE_IMPORT_DATABASE: 'Prima di importare un torneo',
  BEFORE_IMPORT_JSON: 'Prima di importare un torneo'
}

const AUDIT_ACTION: Readonly<Record<string, string>> = {
  TOURNAMENT_CREATED: 'Torneo creato',
  TOURNAMENT_SETTINGS_UPDATED: 'Impostazioni del torneo aggiornate',
  TOURNAMENT_STATUS_CHANGED: 'Stato del torneo aggiornato',
  DATABASE_RESTORED: 'Torneo ripristinato da una copia',
  DATABASE_IMPORTED: 'Torneo importato da file',
  JSON_IMPORTED: 'Torneo importato da JSON',
  MASS_IMPORT_COMMITTED: 'Importazione degli iscritti completata',
  PLAYER_CREATED: 'Giocatore aggiunto',
  PLAYER_UPDATED: 'Giocatore aggiornato',
  PLAYER_TRANSFERRED: 'Giocatore trasferito di squadra',
  PLAYER_DELETED: 'Giocatore eliminato',
  PLAYERS_REORDERED: 'Ordine dei giocatori aggiornato',
  TEAM_CREATED: 'Squadra aggiunta',
  TEAM_UPDATED: 'Squadra aggiornata',
  TEAM_DELETED: 'Squadra eliminata',
  TEAMS_REORDERED: 'Ordine delle squadre aggiornato',
  ROUND_GENERATED: 'Turno generato',
  ROUND_REGENERATED: 'Turno rigenerato',
  ROUND_PAIRINGS_UPDATED: 'Abbinamenti aggiornati',
  ROUND_COLORS_INVERTED: 'Colori dell’incontro invertiti',
  ROUND_PUBLISHED: 'Turno pubblicato',
  ROUND_COMPLETED: 'Turno concluso',
  ROUND_REOPENED: 'Turno riaperto',
  ROUND_RESULT_CORRECTED: 'Risultato corretto',
  ROUND_RESULT_ENTERED: 'Risultato inserito',
  ROUND_BOARD_CORRECTED: 'Risultato di scacchiera corretto',
  ROUND_BOARD_ENTERED: 'Risultato di scacchiera inserito',
  ROUND_MATCH_FORFEIT: 'Forfait registrato',
  ROUND_MATCH_DOUBLE_FORFEIT: 'Doppio forfait registrato',
  ROUND_LINEUPS_CORRECTED: 'Formazione corretta',
  ROUND_LINEUPS_UPDATED: 'Formazione salvata',
  ROUND_WARNING_ACKNOWLEDGED: 'Avviso preso in carico',
  AVAILABILITY_UPDATED: 'Disponibilità aggiornata'
}

export interface AuditEntityContext {
  readonly players: readonly {
    readonly id: string
    readonly firstName: string
    readonly lastName: string
  }[]
  readonly teams: readonly { readonly id: string; readonly name: string }[]
}

function payloadNumber(payload: unknown, field: string): number | null {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return null
  }

  const value = (payload as Record<string, unknown>)[field]
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}

const TIE_BREAK: Readonly<Record<TieBreakCode, string>> = {
  'BH-C1': 'Buchholz Cut 1',
  BH: 'Buchholz',
  SB: 'Sonneborn-Berger',
  GP: 'Punti scacchiere',
  DE: 'Scontro diretto',
  WIN: 'Vittorie',
  BWG: 'Vittorie col Nero'
}

export function tournamentStatusLabel(status: TournamentStatus): string {
  return TOURNAMENT_STATUS[status]
}

export function roundStatusLabel(status: RoundStatus): string {
  return ROUND_STATUS[status]
}

export function byeTypeLabel(byeType: MatchByeType): string {
  return BYE_TYPE[byeType]
}

export function gameResultLabel(result: GameResult | null): string {
  switch (result) {
    case '1-0':
      return '1–0'
    case '0-1':
      return '0–1'
    case '1/2-1/2':
      return '½–½'
    case '1F-0F':
      return '1F–0F'
    case '0F-1F':
      return '0F–1F'
    case '0F-0F':
      return '0F–0F'
    case 'BYE':
      return 'Riposo'
    case 'PENDING':
    default:
      return 'Da giocare'
  }
}

export function initialRankingLabel(rule: InitialRankingRule): string {
  return INITIAL_RANKING[rule] ?? 'Ordine manuale'
}

export function duplicateStrategyLabel(strategy: DuplicateStrategy): string {
  return DUPLICATE_STRATEGY[strategy]
}

export function backupReasonLabel(reason: string): string {
  return BACKUP_REASON[reason] ?? 'Copia automatica'
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION[action] ?? 'Operazione registrata'
}

export function auditEntityLabel(
  entry: Pick<AuditEntryView, 'entityType' | 'entityId' | 'payload'>,
  context: AuditEntityContext
): string {
  const entityType = (entry.entityType ?? '').toUpperCase()

  switch (entityType) {
    case 'TOURNAMENT':
      return 'Torneo'
    case 'PLAYER': {
      const player = context.players.find((candidate) => candidate.id === entry.entityId)

      if (player === undefined) {
        return 'Giocatore'
      }

      return `Giocatore · ${`${player.firstName} ${player.lastName}`.trim()}`
    }
    case 'TEAM': {
      const team = context.teams.find((candidate) => candidate.id === entry.entityId)
      return team === undefined ? 'Squadra' : `Squadra · ${team.name}`
    }
    case 'ROUND': {
      const round = payloadNumber(entry.payload, 'roundNumber')
      return round === null ? 'Turno' : `Turno ${round}`
    }
    case 'MATCH': {
      const round = payloadNumber(entry.payload, 'roundNumber')
      const table = payloadNumber(entry.payload, 'tableNumber')
      const parts = [
        ...(round === null ? [] : [`Turno ${round}`]),
        ...(table === null ? [] : [`tavolo ${table}`])
      ]
      return parts.length === 0 ? 'Incontro' : `Incontro · ${parts.join(', ')}`
    }
    case 'GAME': {
      const round = payloadNumber(entry.payload, 'roundNumber')
      const table = payloadNumber(entry.payload, 'tableNumber')
      const board = payloadNumber(entry.payload, 'boardNumber')
      const parts = [
        ...(round === null ? [] : [`Turno ${round}`]),
        ...(table === null ? [] : [`tavolo ${table}`]),
        ...(board === null ? [] : [`scacchiera ${board}`])
      ]
      return parts.length === 0 ? 'Scacchiera' : `Scacchiera · ${parts.join(', ')}`
    }
    case 'PAIRING_WARNING': {
      const round = payloadNumber(entry.payload, 'roundNumber')
      return round === null ? 'Avviso' : `Avviso · Turno ${round}`
    }
    default:
      return 'Elemento'
  }
}

export function tieBreakLabel(code: string): string {
  return TIE_BREAK[code as TieBreakCode] ?? 'Spareggio'
}

/** Compact tie-break header used by the projector, where columns are narrow. */
export function tieBreakShortLabel(code: string): string {
  switch (code) {
    case 'BH-C1':
      return 'BH-C1'
    case 'BH':
      return 'BH'
    case 'SB':
      return 'SB'
    case 'GP':
      return 'Scacchiere'
    case 'DE':
      return 'Diretto'
    case 'WIN':
      return 'Vittorie'
    case 'BWG':
      return 'Vitt. Nero'
    default:
      return 'Spareggio'
  }
}

interface RoundWarningContext {
  readonly tableNumber?: number | null
  readonly name?: string | null
}

/** Natural Italian wording for a persisted round warning code. */
export function roundWarningMessage(code: string, context: RoundWarningContext = {}): string {
  const name = context.name?.trim()
  const who = name === undefined || name === '' ? 'Il partecipante' : name

  switch (code) {
    case 'REMATCH':
      return 'Questi partecipanti si sono già incontrati.'
    case 'COLOR_THREE_IN_A_ROW':
      return `${who} riceverebbe lo stesso colore per la terza partita consecutiva.`
    case 'COLOR_DIFF_EXCEEDED':
      return `${who} avrebbe più di due partite di differenza tra Bianco e Nero.`
    case 'DOUBLE_FLOAT':
      return `${who} cambierebbe fascia per la seconda volta consecutiva.`
    case 'BYE_REPEATED':
      return `${who} ha già avuto un riposo assegnato.`
    case 'PAIRING_BYE_ASSIGNED':
      return 'Riposo assegnato al partecipante con il punteggio più basso.'
    case 'MANUAL_PAIRING':
      return 'Abbinamento modificato manualmente.'
    case 'COLOR_EXCEPTION':
      return 'Eccezione di colore applicata nell’ultimo turno.'
    case 'PREVIOUS_ROUND_NOT_COMPLETED':
      return 'Il turno precedente non era ancora concluso.'
    case 'CACHE_MISMATCH':
      return 'I punti salvati non coincidono con i risultati: verifica il turno.'
    default:
      return 'Avviso arbitrale da verificare.'
  }
}

function extractRoundAndTable(message: string): { round: number | null; table: number | null } {
  const match = /Round\s+(\d+).*?table\s+(\d+)/i.exec(message)

  if (match === null) {
    return { round: null, table: null }
  }

  return { round: Number(match[1]), table: Number(match[2]) }
}

/** Natural Italian wording for standings warnings, keeping round/table numbers. */
export function standingsWarningMessage(code: string, rawMessage: string): string {
  const { round, table } = extractRoundAndTable(rawMessage)
  const where =
    round !== null && table !== null
      ? `Turno ${round}, tavolo ${table}: `
      : ''

  switch (code) {
    case 'PENDING_RESULTS':
      return `${where}risultato ancora da inserire.`
    case 'DOUBLE_FORFEIT':
      return `${where}doppio forfait.`
    case 'BUCHHOLZ_IN_ROUND_ROBIN':
      return 'Il Buchholz è poco indicato nei gironi all’italiana.'
    case 'GP_IGNORED_IN_INDIVIDUAL':
      return 'I punti scacchiere valgono solo nei tornei a squadre e non entrano in classifica.'
    case 'SCORE':
      return 'Punteggio ricalcolato dai risultati.'
    default:
      return 'Avviso nella classifica da verificare.'
  }
}

/** Slow-score diagnostics come from the round service in English. */
export function cacheWarningMessage(rawMessage: string): string {
  const { round, table } = extractRoundAndTable(rawMessage)

  if (round !== null && table !== null) {
    return `Turno ${round}, tavolo ${table}: i punti salvati non coincidono con i risultati.`
  }

  return 'I punti salvati non coincidono con i risultati: verifica il turno.'
}

/** Translates the known row-level import errors, keeping the raw text for details. */
export function importRowMessage(rawMessage: string): string {
  const message = rawMessage.trim()

  if (/firstName and lastName are required/i.test(message)) {
    return 'Nome e cognome sono obbligatori.'
  }

  if (/teamName is required/i.test(message)) {
    return 'La squadra è obbligatoria in un torneo a squadre.'
  }

  if (/Duplicate row in the same import file/i.test(message)) {
    return 'Riga duplicata nello stesso file.'
  }

  if (/Unable to resolve the team/i.test(message)) {
    return 'Impossibile associare la squadra.'
  }

  const tpn = /TPN\s+(\S+)\s+is already in use/i.exec(message)

  if (tpn !== null) {
    return `Il numero TPN ${tpn[1]} è già in uso.`
  }

  const roster = /Roster order\s+(\S+)\s+is already in use/i.exec(message)

  if (roster !== null) {
    return `L’ordine in formazione ${roster[1]} è già usato in questa squadra.`
  }

  if (/Unknown gender/i.test(message)) {
    return 'Sesso non riconosciuto.'
  }

  if (/Unknown boolean/i.test(message)) {
    return 'Valore attivo/non attivo non riconosciuto.'
  }

  if (/out of range/i.test(message)) {
    return 'Valore fuori intervallo.'
  }

  if (/must be an integer|NaN|not a number/i.test(message)) {
    return 'Valore numerico non valido.'
  }

  return 'Riga non importata: controlla i dati.'
}

const FRIENDLY_ERRORS: Readonly<Record<string, string>> = {
  FORBIDDEN: 'Operazione non consentita.',
  NO_TOURNAMENT: 'Nessun torneo aperto.',
  RECENT_NOT_FOUND: 'Torneo recente non disponibile.',
  FILE_NOT_FOUND: 'File del torneo non trovato.',
  INVALID_DATABASE: 'Il file selezionato non è un torneo valido.',
  BACKUP_NOT_FOUND: 'Copia di sicurezza non trovata.',
  INVALID_BACKUP_NAME: 'Copia di sicurezza non valida.',
  NO_CHANGE: 'Nessuna modifica da applicare.',
  INVALID_STATUS_TRANSITION: 'Passaggio di stato non consentito.',
  NOT_ENOUGH_PARTICIPANTS: 'Servono almeno due partecipanti per attivare il torneo.',
  INVALID_DESTINATION: 'Scegli una destinazione diversa dal file aperto.',
  INVALID_MODE: 'Operazione non disponibile per questo tipo di torneo.',
  DUPLICATE_TPN: 'Numero TPN già in uso.',
  TPN_LOCKED: 'Il TPN non può cambiare dopo la pubblicazione del Turno 1.',
  TEAM_HAS_PLAYERS: 'La squadra ha ancora una formazione.',
  TEAM_HAS_HISTORY: 'La squadra ha partite registrate.',
  ORDER_LOCKED: 'L’ordine è bloccato dopo la pubblicazione del Turno 1.',
  INVALID_ORDER: 'Ordine non valido.',
  INVALID_ORDER_SCOPE: 'Riordino non disponibile per questo torneo.',
  INVALID_TEAM: 'Squadra non valida.',
  TEAM_REQUIRED: 'Seleziona una squadra.',
  TEAM_NOT_FOUND: 'Squadra non trovata.',
  INVALID_TRANSFER: 'Trasferimento non consentito.',
  PLAYER_HAS_HISTORY: 'Il giocatore ha partite registrate.',
  ROUND_NOT_FOUND: 'Turno non trovato.',
  ROUND_OUT_OF_RANGE: 'Turno non previsto dal calendario.',
  ROUND_EXISTS: 'Il turno esiste già.',
  PAIRING_FAILED: 'Non è stato possibile generare gli abbinamenti.',
  ROUND_NOT_DRAFT: 'Il turno non è in bozza.',
  MATCH_NOT_FOUND: 'Incontro non trovato.',
  BOARD_NOT_FOUND: 'Scacchiera non trovata.',
  INVALID_MATCH: 'Incontro non valido.',
  INVALID_RESULT: 'Risultato non valido.',
  INVALID_LINEUP: 'Formazione non valida.',
  WARNING_NOT_FOUND: 'Avviso non trovato.',
  PLAYER_NOT_FOUND: 'Giocatore non trovato.',
  IMPORT_EMPTY: 'Il file non contiene iscritti.',
  UNSUPPORTED_IMPORT: 'Formato non supportato: usa CSV, XLSX o XLS.',
  IMPORT_TOKEN_EXPIRED: 'Anteprima scaduta: scegli di nuovo il file.',
  IMPORT_TEAM_MISSING: 'Alcune squadre non sono state trovate.',
  PRINT_JOB_NOT_FOUND: 'Documento non disponibile.',
  STALE_REVISION: 'I dati sono cambiati nel frattempo. Ricarica e riprova.'
}

const GENERIC_ERROR = 'Operazione non riuscita. Riprova.'

/** Italian message for an IPC/server error code, never the raw English text. */
export function friendlyErrorCode(code: string): string {
  return FRIENDLY_ERRORS[code] ?? GENERIC_ERROR
}

import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import type {
  ImportAnalysis,
  ImportCommitRequest,
  ImportField,
  ImportMapping,
  ImportReport,
  ImportRowError,
  PlayerDraft,
  PlayerRecord,
  TeamRecord,
  TournamentRecord,
  TournamentUpdatedEvent
} from '../../shared/domain'
import {
  findDuplicatePlayer,
  insertPlayer,
  listPlayers,
  updatePlayer
} from '../db/repositories/playerRepository'
import {
  getTeam,
  insertTeam,
  listTeams,
  recalculateAllTeamAverages,
  updateTeam
} from '../db/repositories/teamRepository'
import { AppError } from '../errors'
import type { TournamentSession } from './tournamentSession'

interface ParsedFile {
  readonly token: string
  readonly fileName: string
  readonly fileType: 'CSV' | 'XLSX'
  readonly sheetName: string | null
  readonly headers: readonly string[]
  readonly rows: readonly (readonly string[])[]
  readonly importedAt: number
}

interface ParsedPlayerRow {
  readonly rowNumber: number
  readonly firstName: string
  readonly lastName: string
  readonly gender: PlayerDraft['gender']
  readonly birthYear: number | null
  readonly titleCategory: PlayerDraft['titleCategory']
  readonly eloFide: number
  readonly eloFsi: number
  readonly federation: string
  readonly fideId: string | null
  readonly isActive: boolean
  readonly tpn: number | null
  readonly rosterOrder: number | null
  readonly teamName: string | null
  readonly club: string | null
}

interface TeamPlan {
  readonly key: string
  readonly name: string
  readonly club: string | null
  readonly tpn: number
  readonly existing: TeamRecord | null
  readonly action: 'CREATE' | 'UPDATE'
}

interface PlayerCreatePlan {
  readonly kind: 'CREATE'
  readonly row: ParsedPlayerRow
  readonly teamKey: string | null
  readonly tpn: number | null
  readonly rosterOrder: number | null
}

interface PlayerUpdatePlan {
  readonly kind: 'UPDATE'
  readonly row: ParsedPlayerRow
  readonly player: PlayerRecord
  readonly teamKey: string | null
}

type PlayerPlan = PlayerCreatePlan | PlayerUpdatePlan

const FIELD_ALIASES: Readonly<Record<ImportField, readonly string[]>> = {
  firstName: ['nome', 'first name', 'firstname', 'given name', 'name'],
  lastName: ['cognome', 'last name', 'lastname', 'surname', 'family name'],
  teamName: ['squadra', 'team', 'team name', 'nome squadra', 'societa squadra'],
  club: ['club', 'circolo', 'associazione', 'societa', 'club name'],
  tpn: ['tpn', 'numero tabellone', 'tabellone', 'numero', 'no', 'n'],
  rosterOrder: [
    'ordine',
    'roster',
    'roster order',
    'ordine roster',
    'ordine scacchiera',
    'board order',
    'scacchiera'
  ],
  titleCategory: ['titolo', 'title', 'categoria', 'category', 'cat'],
  gender: ['sesso', 'gender', 'sex'],
  birthYear: ['anno', 'anno nascita', 'birth year', 'birth', 'nato'],
  eloFide: ['elo fide', 'fide elo', 'rating fide', 'fide', 'elo internazionale'],
  eloFsi: ['elo fsi', 'fsi elo', 'rating fsi', 'fsi', 'elo italiano'],
  federation: ['federazione', 'federation', 'fed', 'nazione'],
  fideId: ['fide id', 'fideid', 'id fide', 'matricola fide', 'fide code'],
  isActive: ['attivo', 'attiva', 'active', 'is active', 'in attivita']
}

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function blankToNull(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed === '' ? null : trimmed
}

function parseInteger(
  value: string | undefined,
  label: string,
  minimum: number,
  maximum: number
): number | null {
  const raw = blankToNull(value)

  if (raw === null) {
    return null
  }

  if (!/^\d+$/.test(raw)) {
    throw new Error(`${label} must be an integer`)
  }

  const parsed = Number(raw)

  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${label} is out of range`)
  }

  return parsed
}

function parseGender(value: string | undefined): PlayerDraft['gender'] {
  const raw = normalize(value ?? '')

  if (raw === '' || raw === 'm' || raw === 'maschile' || raw === 'uomo' || raw === 'male') {
    return 'M'
  }

  if (raw === 'f' || raw === 'femminile' || raw === 'donna' || raw === 'female') {
    return 'F'
  }

  throw new Error(`Unknown gender: ${value ?? ''}`)
}

const TITLES = new Set(['GM', 'IM', 'FM', 'CM', 'M', 'CN', '1N', '2N', '3N', 'NC'])

function parseTitle(value: string | undefined): PlayerDraft['titleCategory'] {
  const raw = (value ?? '').trim().toUpperCase()
  return TITLES.has(raw) ? (raw as PlayerDraft['titleCategory']) : 'NC'
}

function parseBoolean(value: string | undefined, fallback = true): boolean {
  const raw = normalize(value ?? '')

  if (raw === '') {
    return fallback
  }

  if (['1', 'si', 'sì', 'yes', 'true', 'attivo', 'attiva'].includes(raw)) {
    return true
  }

  if (['0', 'no', 'false', 'inattivo', 'inattiva'].includes(raw)) {
    return false
  }

  throw new Error(`Unknown boolean value: ${value ?? ''}`)
}

function suggestMapping(headers: readonly string[]): ImportMapping {
  const mapping = Object.fromEntries(
    (Object.keys(FIELD_ALIASES) as ImportField[]).map((field) => [field, null])
  ) as Record<ImportField, number | null>
  const used = new Set<number>()

  for (const field of Object.keys(FIELD_ALIASES) as ImportField[]) {
    const aliases = FIELD_ALIASES[field]

    for (let index = 0; index < headers.length; index += 1) {
      if (used.has(index)) {
        continue
      }

      const header = normalize(headers[index])

      if (aliases.includes(header)) {
        mapping[field] = index
        used.add(index)
        break
      }
    }
  }

  return mapping
}

function readCsv(filePath: string): {
  headers: string[]
  rows: string[][]
  warnings: string[]
} {
  const parsed = Papa.parse<string[]>(readFileSync(filePath, 'utf8'), {
    header: false,
    skipEmptyLines: 'greedy'
  })

  const warnings = parsed.errors.map(
    (error) => `CSV row ${String(error.row ?? '?')}: ${error.message}`
  )
  const matrix = parsed.data.map((row) => row.map((cell) => String(cell ?? '').trim()))

  return { ...splitHeader(matrix), warnings }
}

function readXlsx(filePath: string): {
  headers: string[]
  rows: string[][]
  sheetName: string
  warnings: string[]
} {
  const workbook = XLSX.readFile(filePath, {
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
    cellNF: false,
    bookVBA: false,
    cellDates: false
  })
  const sheetName = workbook.SheetNames[0]

  if (sheetName === undefined) {
    throw new AppError('IMPORT_EMPTY', 'The workbook contains no sheets')
  }

  const sheet = workbook.Sheets[sheetName]
  const matrix = XLSX.utils
    .sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
      blankrows: false
    })
    .map((row) => row.map((cell) => String(cell ?? '').trim()))

  return { ...splitHeader(matrix), sheetName, warnings: [] }
}

function splitHeader(matrix: readonly (readonly string[])[]): {
  headers: string[]
  rows: string[][]
} {
  const nonEmpty = matrix.filter((row) => row.some((cell) => cell.trim() !== ''))

  if (nonEmpty.length === 0) {
    throw new AppError('IMPORT_EMPTY', 'The file contains no rows')
  }

  const headers = [...nonEmpty[0]]
  const rows = nonEmpty.slice(1).map((row) => {
    const padded = [...row]

    while (padded.length < headers.length) {
      padded.push('')
    }

    return padded
  })

  return { headers, rows }
}

function cell(
  row: readonly string[],
  mapping: ImportMapping,
  field: ImportField
): string | undefined {
  const index = mapping[field]
  return index === null ? undefined : row[index]
}

export class ImportService {
  private readonly parsedFiles = new Map<string, ParsedFile>()

  constructor(
    private readonly session: TournamentSession,
    private readonly broadcast: (event: TournamentUpdatedEvent) => void
  ) {}

  async analyze(filePath: string): Promise<ImportAnalysis> {
    const extension = extname(filePath).toLowerCase()
    let parsed: {
      headers: string[]
      rows: string[][]
      sheetName?: string
      warnings: string[]
    }

    if (extension === '.csv') {
      parsed = readCsv(filePath)
    } else if (extension === '.xlsx' || extension === '.xls') {
      parsed = readXlsx(filePath)
    } else {
      throw new AppError('UNSUPPORTED_IMPORT', 'Only CSV, XLSX and XLS files are supported')
    }

    if (parsed.rows.length === 0) {
      throw new AppError('IMPORT_EMPTY', 'The file contains a header but no data rows')
    }

    const token = randomUUID()
    const fileName = filePath.split(/[\\/]/).pop() ?? 'import'
    const now = Date.now()

    for (const [storedToken, stored] of this.parsedFiles) {
      if (now - stored.importedAt > 60 * 60 * 1000) {
        this.parsedFiles.delete(storedToken)
      }
    }

    const file: ParsedFile = {
      token,
      fileName,
      fileType: extension === '.csv' ? 'CSV' : 'XLSX',
      sheetName: parsed.sheetName ?? null,
      headers: parsed.headers,
      rows: parsed.rows,
      importedAt: now
    }

    this.parsedFiles.set(token, file)

    return {
      token,
      fileName,
      fileType: file.fileType,
      sheetName: file.sheetName,
      headers: file.headers,
      sampleRows: file.rows.slice(0, 25),
      totalRows: file.rows.length,
      suggestedMapping: suggestMapping(file.headers),
      warnings: parsed.warnings
    }
  }

  private getParsed(token: string): ParsedFile {
    const parsed = this.parsedFiles.get(token)

    if (parsed === undefined) {
      throw new AppError('IMPORT_TOKEN_EXPIRED', 'Import preview expired; choose the file again')
    }

    if (Date.now() - parsed.importedAt > 60 * 60 * 1000) {
      this.parsedFiles.delete(token)
      throw new AppError('IMPORT_TOKEN_EXPIRED', 'Import preview expired; choose the file again')
    }

    return parsed
  }

  private parseRows(
    parsed: ParsedFile,
    mapping: ImportMapping,
    tournament: TournamentRecord
  ): { rows: ParsedPlayerRow[]; errors: ImportRowError[] } {
    const rows: ParsedPlayerRow[] = []
    const errors: ImportRowError[] = []

    for (let index = 0; index < parsed.rows.length; index += 1) {
      const row = parsed.rows[index]
      const rowNumber = index + 2

      try {
        const firstName = cell(row, mapping, 'firstName')?.trim() ?? ''
        const lastName = cell(row, mapping, 'lastName')?.trim() ?? ''

        if (firstName === '' || lastName === '') {
          throw new Error('firstName and lastName are required')
        }

        const teamName = blankToNull(cell(row, mapping, 'teamName'))

        if (tournament.mode === 'TEAM' && teamName === null) {
          throw new Error('teamName is required in a team tournament')
        }

        rows.push({
          rowNumber,
          firstName,
          lastName,
          gender: parseGender(cell(row, mapping, 'gender')),
          birthYear: parseInteger(
            cell(row, mapping, 'birthYear'),
            'birthYear',
            1900,
            2100
          ),
          titleCategory: parseTitle(cell(row, mapping, 'titleCategory')),
          eloFide:
            parseInteger(cell(row, mapping, 'eloFide'), 'eloFide', 0, 4000) ?? 0,
          eloFsi: parseInteger(cell(row, mapping, 'eloFsi'), 'eloFsi', 0, 4000) ?? 0,
          federation:
            blankToNull(cell(row, mapping, 'federation'))?.toUpperCase() ?? 'ITA',
          fideId: blankToNull(cell(row, mapping, 'fideId')),
          isActive: parseBoolean(cell(row, mapping, 'isActive')),
          tpn: parseInteger(cell(row, mapping, 'tpn'), 'tpn', 1, Number.MAX_SAFE_INTEGER),
          rosterOrder: parseInteger(
            cell(row, mapping, 'rosterOrder'),
            'rosterOrder',
            1,
            Number.MAX_SAFE_INTEGER
          ),
          teamName,
          club: blankToNull(cell(row, mapping, 'club'))
        })
      } catch (error) {
        errors.push({
          rowNumber,
          message: error instanceof Error ? error.message : 'Invalid row'
        })
      }
    }

    return { rows, errors }
  }

  async commit(request: ImportCommitRequest): Promise<ImportReport> {
    const parsed = this.getParsed(request.token)
    const tournament = await this.session.getTournament()
    const { rows, errors: parseErrors } = this.parseRows(
      parsed,
      request.mapping,
      tournament
    )
    const errors = [...parseErrors]
    const existingPlayers = await this.session.read((database) => listPlayers(database))
    const existingTeams = await this.session.read((database) => listTeams(database))
    const teamByName = new Map(
      existingTeams.map((team) => [normalize(team.name), team])
    )
    const teamKeyById = new Map(
      existingTeams.map((team) => [team.id, normalize(team.name)])
    )
    const plannedTeams = new Map<string, TeamPlan>()
    const teamNextTpn = { value: existingTeams.reduce((max, team) => Math.max(max, team.tpn), 0) + 1 }
    const individualNextTpn = {
      value: existingPlayers.reduce((max, player) => Math.max(max, player.tpn ?? 0), 0) + 1
    }
    const usedTpns = new Set(
      existingPlayers
        .map((player) => player.tpn)
        .filter((tpn): tpn is number => tpn !== null)
    )
    const rosterUsed = new Map<string, Set<number>>()
    const rosterNext = new Map<string, number>()

    for (const player of existingPlayers) {
      if (player.teamId === null || player.rosterOrder === null) {
        continue
      }

      const key = teamKeyById.get(player.teamId)

      if (key === undefined) {
        continue
      }

      const used = rosterUsed.get(key) ?? new Set<number>()
      used.add(player.rosterOrder)
      rosterUsed.set(key, used)
      rosterNext.set(key, Math.max(rosterNext.get(key) ?? 1, player.rosterOrder + 1))
    }

    const playerPlans: PlayerPlan[] = []
    const plannedKeys = new Set<string>()
    let skipped = 0

    const planTeam = (name: string, club: string | null): TeamPlan => {
      const key = normalize(name)
      const planned = plannedTeams.get(key)

      if (planned !== undefined) {
        return planned
      }

      const existing = teamByName.get(key) ?? null

      if (existing !== null) {
        if (request.strategy === 'SKIP') {
          const plan: TeamPlan = {
            key,
            name: existing.name,
            club: existing.club,
            tpn: existing.tpn,
            existing,
            action: 'UPDATE'
          }
          plannedTeams.set(key, plan)
          return plan
        }

        if (request.strategy === 'UPDATE') {
          const plan: TeamPlan = {
            key,
            name: existing.name,
            club: club ?? existing.club,
            tpn: existing.tpn,
            existing,
            action: 'UPDATE'
          }
          plannedTeams.set(key, plan)
          return plan
        }
      }

      const plan: TeamPlan = {
        key,
        name,
        club,
        tpn: teamNextTpn.value,
        existing: null,
        action: 'CREATE'
      }
      teamNextTpn.value += 1
      plannedTeams.set(key, plan)
      return plan
    }

    for (const row of rows) {
      try {
        const duplicateKey = `${normalize(row.lastName)}|${normalize(row.firstName)}|${row.birthYear ?? ''}|${(row.fideId ?? '').toUpperCase()}`

        const existingDuplicate = await this.session.read((database) =>
          findDuplicatePlayer(database, {
            fideId: row.fideId,
            firstName: row.firstName,
            lastName: row.lastName,
            birthYear: row.birthYear
          })
        )

        if (existingDuplicate !== null && request.strategy === 'SKIP') {
          skipped += 1
          continue
        }

        const teamPlan = row.teamName === null ? null : planTeam(row.teamName, row.club)
        const teamKey = teamPlan?.key ?? null

        if (plannedKeys.has(duplicateKey) && request.strategy !== 'CREATE') {
          throw new Error('Duplicate row in the same import file')
        }

        plannedKeys.add(duplicateKey)

        if (existingDuplicate !== null && request.strategy === 'UPDATE') {
          if (tournament.status !== 'SETUP') {
            const targetTeamId = teamPlan?.existing?.id ?? null

            if (
              targetTeamId === null ||
              existingDuplicate.teamId !== targetTeamId
            ) {
              throw new Error(
                'Updating this player would transfer a team after the tournament started'
              )
            }
          }

          playerPlans.push({
            kind: 'UPDATE',
            row,
            player: existingDuplicate,
            teamKey
          })
          continue
        }

        const teamId = teamPlan?.existing?.id ?? (teamKey === null ? null : `planned:${teamKey}`)

        if (row.teamName !== null && teamId === null) {
          throw new Error('Unable to resolve the team')
        }

        let tpn: number | null = null
        let rosterOrder: number | null = null

        if (tournament.mode === 'INDIVIDUAL') {
          if (row.tpn !== null) {
            if (usedTpns.has(row.tpn)) {
              throw new Error(`TPN ${row.tpn} is already in use`)
            }

            tpn = row.tpn
          } else {
            while (usedTpns.has(individualNextTpn.value)) {
              individualNextTpn.value += 1
            }

            tpn = individualNextTpn.value
            individualNextTpn.value += 1
          }

          usedTpns.add(tpn)
        } else {
          const key = teamKey as string
          const used = rosterUsed.get(key) ?? new Set<number>()
          rosterUsed.set(key, used)

          if (row.rosterOrder !== null) {
            if (used.has(row.rosterOrder)) {
              throw new Error(`Roster order ${row.rosterOrder} is already in use for this team`)
            }

            rosterOrder = row.rosterOrder
          } else {
            let next = rosterNext.get(key) ?? 1

            while (used.has(next)) {
              next += 1
            }

            rosterOrder = next
            rosterNext.set(key, next + 1)
          }

          used.add(rosterOrder)
        }

        playerPlans.push({
          kind: 'CREATE',
          row,
          teamKey,
          tpn,
          rosterOrder
        })
      } catch (error) {
        errors.push({
          rowNumber: row.rowNumber,
          message: error instanceof Error ? error.message : 'Invalid row'
        })
      }
    }

    const createdTeams = [...plannedTeams.values()].filter((team) => team.action === 'CREATE')
    const updatedTeams = [...plannedTeams.values()].filter(
      (team) => team.action === 'UPDATE' && team.existing !== null
    )

    if (playerPlans.length === 0 && createdTeams.length === 0 && updatedTeams.length === 0) {
      return {
        imported: 0,
        updated: 0,
        skipped,
        teamsCreated: 0,
        errors,
        revision: tournament.revision
      }
    }

    await this.session.snapshot('MASS_IMPORT')

    const createdTeamIds = new Map<string, string>()
    const result = await this.session.mutate(
      'MASS_IMPORT_COMMITTED',
      'TOURNAMENT',
      tournament.id,
      {
        fileName: parsed.fileName,
        strategy: request.strategy,
        plannedPlayers: playerPlans.length,
        plannedTeams: createdTeams.length
      },
      ({ database, tournamentId, now }) => {
        for (const team of createdTeams) {
          const teamRecord: TeamRecord = {
            id: randomUUID(),
            tournamentId,
            tpn: team.tpn,
            name: team.name,
            club: team.club,
            averageElo: 0,
            averageEloSum: 0,
            averageEloCount: 0,
            isWithdrawn: false,
            pausedRounds: [],
            createdAt: now
          }
          insertTeam(database, teamRecord)
          createdTeamIds.set(team.key, teamRecord.id)
        }

        for (const team of updatedTeams) {
          if (team.existing === null) {
            continue
          }

          const current = getTeam(database, team.existing.id)
          updateTeam(database, current.id, {
            name: team.name,
            club: team.club,
            tpn: current.tpn,
            isWithdrawn: current.isWithdrawn,
            pausedRounds: current.pausedRounds
          })
        }

        for (const plan of playerPlans) {
          const teamId =
            plan.teamKey === null
              ? null
              : createdTeamIds.get(plan.teamKey) ??
                teamByName.get(plan.teamKey)?.id ??
                null

          if (plan.row.teamName !== null && teamId === null) {
            throw new AppError('IMPORT_TEAM_MISSING', 'A planned team could not be resolved')
          }

          const draft: PlayerDraft = {
            firstName: plan.row.firstName,
            lastName: plan.row.lastName,
            gender: plan.row.gender,
            birthYear: plan.row.birthYear,
            titleCategory: plan.row.titleCategory,
            eloFide: plan.row.eloFide,
            eloFsi: plan.row.eloFsi,
            federation: plan.row.federation,
            fideId: plan.row.fideId,
            isActive: plan.row.isActive,
            pausedRounds: [],
            tpn: plan.kind === 'CREATE' ? plan.tpn : plan.row.tpn ?? plan.player.tpn,
            teamId,
            rosterOrder:
              plan.kind === 'CREATE'
                ? plan.rosterOrder
                : plan.row.rosterOrder ?? plan.player.rosterOrder
          }

          if (plan.kind === 'UPDATE') {
            updatePlayer(database, plan.player.id, draft, now)
          } else {
            insertPlayer(database, {
              id: randomUUID(),
              tournamentId,
              teamId,
              tpn: draft.tpn ?? null,
              rosterOrder: draft.rosterOrder ?? null,
              firstName: draft.firstName,
              lastName: draft.lastName,
              gender: draft.gender,
              birthYear: draft.birthYear,
              titleCategory: draft.titleCategory,
              eloFide: draft.eloFide,
              eloFsi: draft.eloFsi,
              federation: draft.federation,
              fideId: draft.fideId,
              isActive: draft.isActive,
              pausedRounds: [],
              createdAt: now,
              updatedAt: now
            })
          }
        }

        recalculateAllTeamAverages(database, tournament.boardsPerTeam)

        return {
          imported: playerPlans.filter((plan) => plan.kind === 'CREATE').length,
          updated: playerPlans.filter((plan) => plan.kind === 'UPDATE').length,
          teamsCreated: createdTeams.length
        }
      }
    )

    this.broadcast({
      tournamentId: result.tournamentId,
      revision: result.revision,
      scope: 'IMPORT',
      reason: 'MASS_IMPORT_COMMITTED'
    })

    return {
      ...result.value,
      skipped,
      errors,
      revision: result.revision
    }
  }
}

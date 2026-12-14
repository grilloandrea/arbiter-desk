import { app, ipcMain } from 'electron'
import { inflateSync } from 'node:zlib'
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PrintService } from '../src/main/services/printService'
import { buildPrintDocument, suggestedPdfFileName } from '../src/core/print'
import type { PrintDocument, PrintRequest } from '../src/shared/print'
import {
  createTempWorkspace,
  playerDraft,
  teamDraft,
  tournamentSettings,
  type TempWorkspace
} from '../tests/helpers/database'

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-gpu')

let activeService: PrintService | null = null

ipcMain.handle('print:getDocument', (event) => {
  try {
    if (activeService === null) {
      throw new Error('No print service')
    }
    return { ok: true, data: activeService.getDocumentFor(event.sender.id) }
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'PRINT_JOB_NOT_FOUND',
        message: error instanceof Error ? error.message : String(error)
      }
    }
  }
})

ipcMain.handle('print:ready', (event, diagnostics: { overflowPages: readonly number[] } | undefined) => {
  if (activeService === null) {
    return { ok: false, error: { code: 'PRINT_JOB_NOT_FOUND', message: 'No print service' } }
  }
  return { ok: true, data: activeService.markReady(event.sender.id, diagnostics) }
})

interface PdfInspection {
  readonly fileName: string
  readonly kind: string
  readonly mode: string
  readonly bytes: number
  readonly signature: string
  readonly expectedPages: number
  readonly pageCount: number
  readonly landscape: boolean
  readonly mediaBoxOk: boolean
  readonly mediaBox: readonly number[] | null
  readonly fonts: number
  readonly textOps: number
  readonly drawOps: number
}

function extractStreamText(buffer: Buffer): { text: string; streams: number } {
  const raw = buffer.toString('latin1')
  let inflated = ''
  let streams = 0
  let searchFrom = 0

  for (;;) {
    const marker = raw.indexOf('stream', searchFrom)
    if (marker < 0) {
      break
    }
    // Skip "endstream" occurrences.
    const before = raw.slice(Math.max(0, marker - 3), marker)
    if (before === 'end') {
      searchFrom = marker + 6
      continue
    }
    let start = marker + 6
    if (raw[start] === '\r') start += 1
    if (raw[start] === '\n') start += 1
    const end = raw.indexOf('endstream', start)
    if (end < 0) {
      break
    }
    const chunk = buffer.subarray(start, end)
    try {
      const out = inflateSync(chunk)
      inflated += out.toString('latin1')
      streams += 1
    } catch {
      // Non-Flate stream or object stream; ignore for text-op counting.
    }
    searchFrom = end + 9
  }

  return { text: inflated, streams }
}

function inspectPdf(
  filePath: string,
  fileName: string,
  document: PrintDocument
): PdfInspection {
  const buffer = readFileSync(filePath)
  const raw = buffer.toString('latin1')
  const signature = buffer.subarray(0, 5).toString('ascii')
  const pageCount = (raw.match(/\/Type\s*\/Page\b/g) ?? []).length
  const mediaBoxMatch = raw.match(
    /\/MediaBox\s*\[\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*\]/
  )
  const mediaBox = mediaBoxMatch
    ? mediaBoxMatch.slice(1).map((entry) => Number(entry))
    : null
  const width = mediaBox === null ? 0 : Math.abs(mediaBox[2] - mediaBox[0])
  const height = mediaBox === null ? 0 : Math.abs(mediaBox[3] - mediaBox[1])
  const portrait = Math.abs(width - 595.28) < 4 && Math.abs(height - 841.89) < 4
  const landscape = Math.abs(width - 841.89) < 4 && Math.abs(height - 595.28) < 4
  const mediaBoxOk = document.landscape ? landscape : portrait
  const strings = extractStreamText(buffer)
  const fonts = (raw.match(/\/Type\s*\/Font\b/g) ?? []).length
  const textOps = (strings.text.match(/\bTj\b|\bTJ\b/g) ?? []).length
  const drawOps = (strings.text.match(/\bTf\b/g) ?? []).length

  return {
    fileName,
    kind: document.kind,
    mode: document.meta.mode,
    bytes: statSync(filePath).size,
    signature,
    expectedPages: document.pages.length,
    pageCount,
    landscape: document.landscape,
    mediaBoxOk,
    mediaBox,
    fonts,
    textOps,
    drawOps
  }
}

async function exportAll(
  workspace: TempWorkspace,
  outDir: string,
  requests: readonly PrintRequest[],
  inspections: PdfInspection[]
): Promise<void> {
  const service = new PrintService(workspace.session)
  activeService = service
  let index = 0

  for (const request of requests) {
    const document = await service.buildDocument(request)
    index += 1
    const suggested = suggestedPdfFileName(document)
    const fileName = `${document.meta.mode.toLowerCase()}-${String(index).padStart(2, '0')}-${suggested}`
    const target = join(outDir, fileName)
    await service.exportDocument(document, target)
    inspections.push(inspectPdf(target, fileName, document))
  }
}

async function seedIndividualWorkspace(): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings({
      name: 'Torneo Individuale Smoke — Nomi Molto Lunghi',
      totalRounds: 2,
      categoryReferenceYear: 2026
    }),
    workspace.databasePath
  )

  const firstNames = [
    'Alessandra Maria',
    'Bruno',
    'Carla',
    'Dario',
    'Elena Sofia',
    'Fabio',
    'Giulia',
    'Hector',
    'Ilaria',
    'Jacopo'
  ]
  const lastNames = [
    'Della Valle Lunghissima',
    'Bianchi',
    'Verdi',
    'Neri',
    'Russo',
    'Esposito',
    'Romano',
    'Colombo',
    'Ricci',
    'Marino'
  ]

  for (let index = 0; index < 34; index += 1) {
    await workspace.players.create(
      playerDraft(firstNames[index % firstNames.length] as string, `${lastNames[index % lastNames.length] as string} ${index + 1}`, {
        tpn: index + 1,
        gender: index % 3 === 0 ? 'F' : 'M',
        birthYear: index % 10 === 0 ? 2012 : index % 11 === 0 ? 1955 : index % 7 === 0 ? 2008 : 1988,
        eloFide: index % 8 === 0 ? 0 : 2350 - index * 28,
        eloFsi: index % 8 === 0 ? 1420 : 0,
        titleCategory: index % 6 === 0 ? 'FM' : index % 9 === 0 ? '1N' : 'NC'
      })
    )
  }

  await workspace.tournaments.setStatus('ACTIVE')
  await workspace.rounds.generate({ roundNumber: 1 })
  await workspace.rounds.publish(1)
  const round1 = await workspace.rounds.getState({ roundNumber: 1 })

  for (let index = 0; index < (round1.detail?.matches.length ?? 0); index += 1) {
    const match = round1.detail?.matches[index]
    if (match !== undefined && match.byeType === 'NONE') {
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: match.tableNumber,
        result: index % 3 === 0 ? '1-0' : index % 3 === 1 ? '1/2-1/2' : '0-1'
      })
    }
  }
  await workspace.rounds.complete(1)
  await workspace.rounds.generate({ roundNumber: 2 })
  await workspace.rounds.publish(2)
  const round2 = await workspace.rounds.getState({ roundNumber: 2 })

  for (let index = 0; index < (round2.detail?.matches.length ?? 0); index += 1) {
    const match = round2.detail?.matches[index]
    if (match !== undefined && match.byeType === 'NONE') {
      await workspace.rounds.enterResult({
        roundNumber: 2,
        tableNumber: match.tableNumber,
        result: index % 4 === 0 ? '1-0' : index % 4 === 1 ? '1/2-1/2' : index % 4 === 2 ? '0-1' : '1/2-1/2'
      })
    }
  }
  await workspace.rounds.complete(2)
  return workspace
}

async function seedDoubleRoundRobinWorkspace(): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings({
      name: 'Doppio Girone Smoke',
      pairingSystem: 'ROUND_ROBIN',
      roundRobinCycles: 2,
      totalRounds: 6,
      categoryReferenceYear: 2026
    }),
    workspace.databasePath
  )

  for (let index = 1; index <= 4; index += 1) {
    await workspace.players.create(
      playerDraft(`Giocatore ${index}`, `Cognome Lungo Doppio Girone ${index}`, {
        tpn: index,
        gender: index % 2 === 0 ? 'F' : 'M',
        birthYear: index === 1 ? 2012 : index === 2 ? 1955 : 1992,
        eloFide: 2100 - index * 35
      })
    )
  }
  await workspace.tournaments.setStatus('ACTIVE')

  for (let round = 1; round <= 4; round += 1) {
    await workspace.rounds.generate({ roundNumber: round })
    await workspace.rounds.publish(round)
    const state = await workspace.rounds.getState({ roundNumber: round })
    for (const match of state.detail?.matches ?? []) {
      if (match.byeType === 'NONE') {
        await workspace.rounds.enterResult({
          roundNumber: round,
          tableNumber: match.tableNumber,
          result: round % 2 === 1 ? '1-0' : '1/2-1/2'
        })
      }
    }
    await workspace.rounds.complete(round)
  }
  return workspace
}

async function seedTeamWorkspace(): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings({
      name: 'Campionato Squadre B=20 Smoke',
      mode: 'TEAM',
      boardsPerTeam: 20,
      totalRounds: 1,
      categoryReferenceYear: 2026,
      tieBreaks: ['BH-C1', 'BH', 'GP', 'DE', 'WIN']
    }),
    workspace.databasePath
  )

  for (let teamIndex = 1; teamIndex <= 4; teamIndex += 1) {
    await workspace.teams.create(
      teamDraft(`Squadra ${teamIndex} Nome Molto Lungo`, {
        club: `Circolo Scacchistico ${teamIndex}`,
        tpn: teamIndex
      })
    )
    const snapshot = await workspace.session.getSnapshot()
    const team = snapshot?.teams.find((entry) => entry.tpn === teamIndex)

    for (let playerIndex = 1; playerIndex <= 20; playerIndex += 1) {
      await workspace.players.create(
        playerDraft(`Giocatore ${teamIndex}-${playerIndex}`, `Cognome Molto Lungo ${teamIndex}-${playerIndex}`, {
          teamId: team?.id,
          rosterOrder: playerIndex,
          gender: playerIndex % 4 === 0 ? 'F' : 'M',
          birthYear: playerIndex === 1 ? 2011 : playerIndex === 2 ? 1955 : 1992,
          eloFide: 2250 - teamIndex * 40 - playerIndex * 3,
          titleCategory: playerIndex === 1 ? 'CM' : 'NC'
        })
      )
    }
  }

  await workspace.tournaments.setStatus('ACTIVE')
  await workspace.rounds.generate({ roundNumber: 1 })
  await workspace.rounds.publish(1)
  const state = await workspace.rounds.getState({ roundNumber: 1 })

  for (const match of state.detail?.matches ?? []) {
    if (match.byeType !== 'NONE') {
      continue
    }
    for (const game of match.games) {
      const pattern = (game.boardNumber + match.tableNumber) % 4
      await workspace.rounds.enterBoardResult({
        roundNumber: 1,
        tableNumber: match.tableNumber,
        boardNumber: game.boardNumber,
        result: pattern === 0 ? '1-0' : pattern === 1 ? '1/2-1/2' : pattern === 2 ? '0-1' : '1/2-1/2'
      })
    }
  }
  await workspace.rounds.complete(1)
  return workspace
}

async function main(): Promise<void> {
  const outDir = process.env['STEP6_PDF_DIR']
  if (outDir === undefined || outDir === '') {
    throw new Error('STEP6_PDF_DIR is required')
  }
  mkdirSync(outDir, { recursive: true })
  const inspections: PdfInspection[] = []

  const individual = await seedIndividualWorkspace()
  try {
    await exportAll(
      individual,
      outDir,
      [
        { kind: 'ROSTER' },
        { kind: 'ROSTER', filter: { kind: 'FEMALE' } },
        { kind: 'PAIRINGS', roundNumber: 1 },
        { kind: 'SCORESHEETS', roundNumber: 1 },
        { kind: 'STANDINGS' },
        { kind: 'STANDINGS', filter: { kind: 'FEMALE' } },
        { kind: 'STANDINGS', filter: { kind: 'UNDER', ageLimit: 18 } },
        { kind: 'STANDINGS', filter: { kind: 'ELO_BAND', eloMin: 1800, eloMax: 2099 } },
        { kind: 'CROSSTABLE' }
      ],
      inspections
    )
  } finally {
    individual.cleanup()
  }

  const doubleRr = await seedDoubleRoundRobinWorkspace()
  try {
    await exportAll(
      doubleRr,
      outDir,
      [{ kind: 'CROSSTABLE' }, { kind: 'PAIRINGS', roundNumber: 4 }],
      inspections
    )
  } finally {
    doubleRr.cleanup()
  }

  const team = await seedTeamWorkspace()
  try {
    await exportAll(
      team,
      outDir,
      [
        { kind: 'ROSTER' },
        { kind: 'PAIRINGS', roundNumber: 1 },
        { kind: 'SCORESHEETS', roundNumber: 1 },
        { kind: 'STANDINGS' },
        { kind: 'STANDINGS', filter: { kind: 'ELO_BAND', eloMin: 2000 } },
        { kind: 'CROSSTABLE' }
      ],
      inspections
    )
  } finally {
    team.cleanup()
  }

  writeFileSync(join(outDir, 'summary.json'), JSON.stringify(inspections, null, 2))
  console.log(`PRINT_SUMMARY:${JSON.stringify(inspections)}`)
}

app
  .whenReady()
  .then(async () => {
    try {
      await main()
      app.exit(0)
    } catch (error) {
      console.error('[step6-print-harness] failed', error)
      app.exit(1)
    }
  })
  .catch((error: unknown) => {
    console.error('[step6-print-harness] startup failed', error)
    app.exit(1)
  })

app.on('window-all-closed', () => {
  // Keep the harness alive until main() exits explicitly.
})

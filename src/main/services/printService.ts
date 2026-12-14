import { randomUUID } from 'node:crypto'
import { rename, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type {
  PdfExportResult,
  PrintDocument,
  PrintReadyDiagnostics,
  PrintRequest
} from '../../shared/print'
import {
  buildPrintDocument,
  PrintBuildError,
  suggestedPdfFileName
} from '../../core/print'
import { AppError } from '../errors'
import { trustSender } from '../security/trustedSenders'
import { createPrintWindow } from '../windows/printWindow'
import { loadRendererPage } from '../windows/loadRendererPage'
import { loadPrintSource } from './printData'
import type { TournamentSession } from './tournamentSession'

const PRINT_READY_TIMEOUT_MS = 25_000

async function writePdfAtomically(destination: string, data: Buffer): Promise<void> {
  const tempPath = join(
    dirname(destination),
    `.${basename(destination)}.${randomUUID()}.tmp`
  )

  try {
    await writeFile(tempPath, data)

    try {
      await rename(tempPath, destination)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code

      if (code === 'EEXIST' || code === 'EPERM' || code === 'EACCES') {
        // Windows does not always replace an existing destination from rename.
        try {
          await unlink(destination)
        } catch {
          // The destination may not exist after all; retry the rename below.
        }
        await rename(tempPath, destination)
      } else {
        throw error
      }
    }
  } catch (error) {
    try {
      await unlink(tempPath)
    } catch {
      // Nothing to clean up.
    }
    throw error
  }
}

/**
 * Builds immutable print models from a single serialised database read and
 * renders them to PDF through a hidden local BrowserWindow. Live tournament
 * updates never touch an in-flight print window: the document is captured
 * once and passed through a dedicated PRINT-role IPC channel.
 */
export class PrintService {
  private readonly documents = new Map<number, PrintDocument>()
  private readonly readyResolvers = new Map<number, () => void>()
  private readonly diagnostics = new Map<number, PrintReadyDiagnostics>()
  private jobQueue: Promise<unknown> = Promise.resolve()

  constructor(private readonly session: TournamentSession) {}

  async buildDocument(request: PrintRequest): Promise<PrintDocument> {
    if (!this.session.isOpen) {
      throw new AppError('NO_TOURNAMENT', 'No tournament is open')
    }

    const source = await this.session.read((database) =>
      loadPrintSource(database)
    )

    try {
      return buildPrintDocument(source, request)
    } catch (error) {
      if (error instanceof PrintBuildError) {
        throw new AppError(error.code, error.message)
      }
      throw error
    }
  }

  getDocumentFor(webContentsId: number): PrintDocument {
    const document = this.documents.get(webContentsId)

    if (document === undefined) {
      throw new AppError('PRINT_JOB_NOT_FOUND', 'No print job is active for this window')
    }

    return document
  }

  markReady(
    webContentsId: number,
    diagnostics?: PrintReadyDiagnostics
  ): boolean {
    if (diagnostics !== undefined) {
      this.diagnostics.set(webContentsId, diagnostics)
    }

    const resolver = this.readyResolvers.get(webContentsId)

    if (resolver !== undefined) {
      this.readyResolvers.delete(webContentsId)
      resolver()
    }

    return true
  }

  private runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.jobQueue.then(task, task)
    this.jobQueue = next.then(
      () => undefined,
      () => undefined
    )
    return next
  }

  private async renderPdf(document: PrintDocument): Promise<Buffer> {
    const window = createPrintWindow()
    const contents = window.webContents
    const id = contents.id

    trustSender(contents, 'PRINT')
    this.documents.set(id, document)

    try {
      const ready = new Promise<void>((resolve, reject) => {
        let settled = false
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true
            this.readyResolvers.delete(id)
            reject(
              new AppError(
                'PRINT_TIMEOUT',
                'The print document did not finish loading in time'
              )
            )
          }
        }, PRINT_READY_TIMEOUT_MS)

        const finish = (): void => {
          if (!settled) {
            settled = true
            clearTimeout(timer)
            resolve()
          }
        }
        const fail = (error: unknown): void => {
          if (!settled) {
            settled = true
            clearTimeout(timer)
            reject(error)
          }
        }

        this.readyResolvers.set(id, finish)
        contents.once('did-fail-load', (_event, code, description) => {
          fail(
            new AppError(
              'PRINT_LOAD_FAILED',
              `Print page failed to load (${code}): ${description}`
            )
          )
        })
        contents.once('render-process-gone', (_event, details) => {
          fail(
            new AppError(
              'PRINT_RENDER_FAILED',
              `Print renderer terminated: ${details.reason}`
            )
          )
        })
        contents.once('destroyed', () => {
          fail(new AppError('PRINT_CANCELLED', 'Print window was closed before rendering'))
        })
      })

      loadRendererPage(window, 'print.html')
      await ready
      const diagnostics = this.diagnostics.get(id)

      if (
        diagnostics !== undefined &&
        diagnostics.overflowPages.length > 0
      ) {
        throw new AppError(
          'PRINT_LAYOUT_OVERFLOW',
          'The print layout overflowed one or more A4 sheets',
          { overflowPages: diagnostics.overflowPages }
        )
      }

      return await contents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        landscape: document.landscape,
        preferCSSPageSize: true,
        generateTaggedPDF: true,
        generateDocumentOutline: true
      })
    } finally {
      this.readyResolvers.delete(id)
      this.documents.delete(id)
      this.diagnostics.delete(id)

      if (!window.isDestroyed()) {
        window.destroy()
      }
    }
  }

  async exportDocument(
    document: PrintDocument,
    destinationPath: string
  ): Promise<PdfExportResult> {
    return this.runExclusive(async () => {
      const pdf = await this.renderPdf(document)
      const signature = pdf.subarray(0, 5).toString('ascii')

      if (signature !== '%PDF-') {
        throw new AppError(
          'PDF_GENERATION_FAILED',
          'Electron did not produce a valid PDF payload'
        )
      }

      await writePdfAtomically(destinationPath, pdf)

      return {
        filePath: destinationPath,
        bytes: pdf.length,
        kind: document.kind
      }
    })
  }

  async exportPdf(
    request: PrintRequest,
    chooseDestination: (suggestedName: string) => Promise<string | null>
  ): Promise<PdfExportResult | null> {
    const document = await this.buildDocument(request)
    const target = await chooseDestination(suggestedPdfFileName(document))

    if (target === null) {
      return null
    }

    return this.exportDocument(document, target)
  }
}

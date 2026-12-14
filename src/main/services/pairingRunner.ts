import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Worker } from 'node:worker_threads'
import { pairRound } from '../../core/pairing/swiss'
import type { PairingInput, PairingOutcome } from '../../core/types'
import { AppError } from '../errors'

export interface PairingRunner {
  run(input: PairingInput): Promise<PairingOutcome>
}

export class InProcessPairingRunner implements PairingRunner {
  async run(input: PairingInput): Promise<PairingOutcome> {
    return pairRound(input)
  }
}

interface WorkerReply {
  readonly ok: boolean
  readonly outcome?: PairingOutcome
  readonly error?: string
}

/**
 * electron-builder unpacks the pairing worker and its shared chunk from the
 * ASAR archive. Node worker_threads cannot execute an entry point inside an
 * ASAR file, so packaged builds resolve the sibling `app.asar.unpacked` copy.
 */
export function resolveWorkerFile(baseDirectory: string): string {
  const bundled = join(baseDirectory, 'workers', 'pairingWorker.js')
  const unpacked = bundled.replace(
    /app\.asar([\\/])/,
    'app.asar.unpacked$1'
  )

  if (unpacked !== bundled && existsSync(unpacked)) {
    return unpacked
  }

  return bundled
}

export function defaultPairingWorkerFile(): string {
  return resolveWorkerFile(__dirname)
}

/**
 * Runs the pure Swiss engine in a worker thread so a large field never blocks
 * the Main event loop. A missing compiled worker (unit tests, source layout)
 * falls back to the same pure function in process.
 */
export class WorkerPairingRunner implements PairingRunner {
  private readonly fallback = new InProcessPairingRunner()

  constructor(
    private readonly workerFile = defaultPairingWorkerFile(),
    private readonly timeoutMs = 60_000
  ) {}

  async run(input: PairingInput): Promise<PairingOutcome> {
    if (!existsSync(this.workerFile)) {
      return this.fallback.run(input)
    }

    return new Promise<PairingOutcome>((resolve, reject) => {
      const worker = new Worker(this.workerFile)
      let settled = false

      const finish = (task: () => void): void => {
        if (settled) {
          return
        }

        settled = true
        clearTimeout(timer)
        task()
        void worker.terminate()
      }

      const timer = setTimeout(() => {
        finish(() => {
          reject(
            new AppError('PAIRING_WORKER_TIMEOUT', 'The pairing worker timed out', {
              timeoutMs: this.timeoutMs
            })
          )
        })
      }, this.timeoutMs)

      worker.once('message', (message: WorkerReply) => {
        finish(() => {
          if (message.ok && message.outcome !== undefined) {
            resolve(message.outcome)
            return
          }

          reject(
            new AppError(
              'PAIRING_WORKER_FAILED',
              message.error ?? 'The pairing worker returned an invalid reply'
            )
          )
        })
      })

      worker.once('error', (error: Error) => {
        finish(() => {
          reject(
            new AppError('PAIRING_WORKER_FAILED', error.message, {
              workerFile: this.workerFile
            })
          )
        })
      })

      worker.once('exit', (code) => {
        if (!settled && code !== 0) {
          finish(() => {
            reject(
              new AppError('PAIRING_WORKER_FAILED', 'The pairing worker exited unexpectedly', {
                exitCode: code
              })
            )
          })
        }
      })

      worker.postMessage({ input })
    })
  }
}

export function createDefaultPairingRunner(): PairingRunner {
  return new WorkerPairingRunner()
}

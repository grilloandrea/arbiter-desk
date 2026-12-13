import { parentPort } from 'node:worker_threads'
import { pairRound } from '../../core/pairing/swiss'
import type { PairingInput } from '../../core/types'

interface PairingRequest {
  readonly input: PairingInput
}

/**
 * Worker entry point. It receives one plain pairing input, runs the pure
 * deterministic engine and replies with the structured outcome. It never
 * touches SQLite, Electron or the filesystem.
 */
if (parentPort !== null) {
  parentPort.on('message', (message: PairingRequest) => {
    try {
      const outcome = pairRound(message.input)
      parentPort?.postMessage({ ok: true, outcome })
    } catch (error) {
      parentPort?.postMessage({
        ok: false,
        error: error instanceof Error ? error.message : 'Unknown pairing failure'
      })
    }
  })
}

import type { IpcResponse } from '../../../shared/domain'
import type {
  PairingSystem,
  TournamentMode,
  TournamentStatus
} from '../../../shared/domain'
import { friendlyErrorCode, tieBreakLabel as tieBreakText, tournamentStatusLabel } from './labels'

export interface ErrorPresentation {
  readonly message: string
  readonly detail: string | null
}

/** Renderer error carrying the IPC code and the raw detail for the technical panel. */
export class UiError extends Error {
  constructor(
    readonly code: string,
    readonly rawMessage: string,
    readonly details?: Readonly<Record<string, unknown>>,
    friendly?: string
  ) {
    super(friendly ?? friendlyErrorCode(code))
    this.name = 'UiError'
  }
}

export function unwrap<T>(response: IpcResponse<T>): T {
  if (!response.ok) {
    throw new UiError(response.error.code, response.error.message, response.error.details)
  }

  return response.data
}

export function presentError(error: unknown): ErrorPresentation {
  if (error instanceof UiError) {
    return {
      message: error.message,
      detail: [error.code, error.rawMessage].filter((part) => part !== '').join(' · ')
    }
  }

  if (error instanceof Error) {
    return { message: friendlyErrorCode('INTERNAL_ERROR'), detail: error.message }
  }

  return { message: friendlyErrorCode('INTERNAL_ERROR'), detail: null }
}

export function errorMessage(error: unknown): string {
  return presentError(error).message
}

export function errorDetail(error: unknown): string | null {
  return presentError(error).detail
}

export function formatDate(value: string): string {
  try {
    return new Intl.DateTimeFormat('it-IT', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return value
  }
}

export function formatBytes(value: number): string {
  if (value < 1024) {
    return `${value} B`
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`
  }

  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function statusLabel(status: TournamentStatus): string {
  return tournamentStatusLabel(status)
}

export function modeLabel(mode: TournamentMode): string {
  return mode === 'INDIVIDUAL' ? 'Individuale' : 'Squadre'
}

export function pairingLabel(system: PairingSystem): string {
  return system === 'SWISS' ? 'Svizzero' : 'Girone all’italiana'
}

export function tieBreakLabel(code: string): string {
  return tieBreakText(code)
}

export function splitPausedRounds(value: string): number[] {
  return [
    ...new Set(
      value
        .split(/[,\s;]+/)
        .map((entry) => entry.trim())
        .filter((entry) => entry !== '')
        .map((entry) => Number(entry))
        .filter((entry) => Number.isInteger(entry) && entry >= 1)
    )
  ].sort((left, right) => left - right)
}

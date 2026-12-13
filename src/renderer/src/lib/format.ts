import type { IpcResponse } from '@shared/domain'
import type {
  PairingSystem,
  TournamentMode,
  TournamentStatus
} from '@shared/domain'

export function unwrap<T>(response: IpcResponse<T>): T {
  if (!response.ok) {
    throw new Error(response.error.message)
  }

  return response.data
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Errore sconosciuto'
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
  if (status === 'SETUP') return 'In preparazione'
  if (status === 'ACTIVE') return 'In corso'
  return 'Concluso'
}

export function modeLabel(mode: TournamentMode): string {
  return mode === 'INDIVIDUAL' ? 'Individuale' : 'Squadre'
}

export function pairingLabel(system: PairingSystem): string {
  return system === 'SWISS' ? 'Svizzero' : 'Girone all’italiana'
}

export function tieBreakLabel(code: string): string {
  const labels: Record<string, string> = {
    'BH-C1': 'Buchholz Cut 1',
    BH: 'Buchholz',
    SB: 'Sonneborn-Berger',
    GP: 'Game points',
    DE: 'Scontro diretto',
    WIN: 'Vittorie',
    BWG: 'Vittorie col Nero'
  }

  return labels[code] ?? code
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

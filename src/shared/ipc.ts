/**
 * Canonical IPC channel names. Keep this module free of Electron and Node
 * imports: it is shared by the Main process, the preload bridge and tests.
 */
export const IPC_CHANNELS = {
  health: 'app:health'
} as const

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS]

export interface DatabaseHealth {
  readonly state: 'closed' | 'open'
  readonly journalMode: string | null
}

export interface HealthInfo {
  readonly appVersion: string
  readonly electronVersion: string
  readonly chromeVersion: string
  readonly nodeVersion: string
  readonly platform: string
  readonly offline: true
  readonly database: DatabaseHealth
}

export interface ArbiterDeskApi {
  readonly getHealth: () => Promise<HealthInfo>
}

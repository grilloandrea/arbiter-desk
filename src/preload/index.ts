import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type ArbiterDeskApi,
  type CloseResult,
  type ExportResult,
  type HealthInfo
} from '../shared/ipc'
import type {
  AppPreferences,
  BackupFile,
  CreateBackupInput,
  ImportAnalysis,
  ImportCommitRequest,
  ImportReport,
  IpcResponse,
  MutationResult,
  PlayerDraft,
  PlayerUpdateInput,
  ReorderInput,
  TeamDraft,
  TeamUpdateInput,
  TournamentSettingsInput,
  TournamentSnapshot,
  TournamentStatus,
  TournamentUpdatedEvent,
  TransferPlayerInput
} from '../shared/domain'

const invoke = <T>(channel: string, ...args: readonly unknown[]): Promise<IpcResponse<T>> =>
  ipcRenderer.invoke(channel, ...args) as Promise<IpcResponse<T>>

const api: ArbiterDeskApi = {
  getHealth: () => ipcRenderer.invoke(IPC_CHANNELS.health) as Promise<HealthInfo>,
  onTournamentUpdated: (listener) => {
    const handler = (_event: Electron.IpcRendererEvent, payload: TournamentUpdatedEvent): void => {
      listener(payload)
    }

    ipcRenderer.on(IPC_CHANNELS.tournamentUpdated, handler)

    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.tournamentUpdated, handler)
    }
  },
  preferences: {
    get: () => invoke<AppPreferences>(IPC_CHANNELS.preferencesGet)
  },
  tournament: {
    create: (settings: TournamentSettingsInput) =>
      invoke<TournamentSnapshot | null>(IPC_CHANNELS.tournamentCreate, settings),
    openDialog: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.tournamentOpenDialog),
    openRecent: (recentId: string) =>
      invoke<TournamentSnapshot | null>(IPC_CHANNELS.tournamentOpenRecent, recentId),
    readSettings: (recentId: string) =>
      invoke<TournamentSettingsInput>(IPC_CHANNELS.tournamentReadSettings, recentId),
    close: () => invoke<CloseResult>(IPC_CHANNELS.tournamentClose),
    getSnapshot: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.tournamentGetSnapshot),
    updateSettings: (settings: TournamentSettingsInput) =>
      invoke<MutationResult>(IPC_CHANNELS.tournamentUpdateSettings, settings),
    setStatus: (status: TournamentStatus) =>
      invoke<MutationResult>(IPC_CHANNELS.tournamentSetStatus, status)
  },
  players: {
    create: (draft: PlayerDraft) =>
      invoke<MutationResult>(IPC_CHANNELS.playerCreate, draft),
    update: (input: PlayerUpdateInput) =>
      invoke<MutationResult>(IPC_CHANNELS.playerUpdate, input),
    delete: (playerId: string) =>
      invoke<MutationResult>(IPC_CHANNELS.playerDelete, playerId),
    reorder: (input: ReorderInput) =>
      invoke<MutationResult>(IPC_CHANNELS.playerReorder, input),
    transfer: (input: TransferPlayerInput) =>
      invoke<MutationResult>(IPC_CHANNELS.playerTransfer, input)
  },
  teams: {
    create: (draft: TeamDraft) =>
      invoke<MutationResult>(IPC_CHANNELS.teamCreate, draft),
    update: (input: TeamUpdateInput) =>
      invoke<MutationResult>(IPC_CHANNELS.teamUpdate, input),
    delete: (teamId: string) =>
      invoke<MutationResult>(IPC_CHANNELS.teamDelete, teamId),
    reorder: (orderedIds: readonly string[]) =>
      invoke<MutationResult>(IPC_CHANNELS.teamReorder, orderedIds)
  },
  imports: {
    analyze: () => invoke<ImportAnalysis | null>(IPC_CHANNELS.importAnalyze),
    commit: (request: ImportCommitRequest) =>
      invoke<ImportReport>(IPC_CHANNELS.importCommit, request)
  },
  backups: {
    create: (input: CreateBackupInput) =>
      invoke<BackupFile>(IPC_CHANNELS.backupCreate, input),
    list: () => invoke<readonly BackupFile[]>(IPC_CHANNELS.backupList),
    restore: (fileName: string) =>
      invoke<TournamentSnapshot>(IPC_CHANNELS.backupRestore, fileName)
  },
  files: {
    exportDatabase: () => invoke<ExportResult | null>(IPC_CHANNELS.exportDatabase),
    importDatabase: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.importDatabase),
    exportJson: () => invoke<ExportResult | null>(IPC_CHANNELS.exportJson),
    importJson: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.importJson)
  }
}

contextBridge.exposeInMainWorld('arbiterDesk', api)

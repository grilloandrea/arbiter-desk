import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type ArbiterDeskApi,
  type CloseResult,
  type ExportResult,
  type HealthInfo
} from '../shared/ipc'
import type {
  AcknowledgeWarningInput,
  AppPreferences,
  AuditListRequest,
  AuditListResult,
  AvailabilityInput,
  BackupFile,
  BoardResultInput,
  CreateBackupInput,
  DeleteBackupResult,
  GenerateRoundInput,
  ImportAnalysis,
  ImportCommitRequest,
  ImportReport,
  InvertMatchInput,
  IpcResponse,
  MatchForfeitInput,
  MutationResult,
  PlayerDraft,
  PlayerUpdateInput,
  RemoveRecentResult,
  ReorderInput,
  RoundManagerState,
  RoundResultInput,
  RoundStateRequest,
  SaveDraftPairingsInput,
  SaveLineupsInput,
  TeamDraft,
  TeamUpdateInput,
  TournamentSettingsInput,
  TournamentSnapshot,
  TournamentStatus,
  TournamentUpdatedEvent,
  TransferPlayerInput
} from '../shared/domain'
import type { PdfExportResult, PrintRequest } from '../shared/print'
import type {
  ProjectorAdminState,
  ProjectorUpdateInput,
  ProjectorUpdatedEvent
} from '../shared/projector'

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
    get: () => invoke<AppPreferences>(IPC_CHANNELS.preferencesGet),
    removeRecent: (recentId: string) =>
      invoke<RemoveRecentResult>(IPC_CHANNELS.preferencesRemoveRecent, recentId)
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
  audit: {
    list: (request: AuditListRequest = {}) =>
      invoke<AuditListResult>(IPC_CHANNELS.auditList, request)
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
  rounds: {
    getState: (request: RoundStateRequest = {}) =>
      invoke<RoundManagerState>(IPC_CHANNELS.roundGetState, request),
    generate: (input: GenerateRoundInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundGenerate, input),
    savePairings: (input: SaveDraftPairingsInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundSavePairings, input),
    invertMatch: (input: InvertMatchInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundInvertMatch, input),
    publish: (roundNumber: number) =>
      invoke<MutationResult>(IPC_CHANNELS.roundPublish, roundNumber),
    complete: (roundNumber: number) =>
      invoke<MutationResult>(IPC_CHANNELS.roundComplete, roundNumber),
    reopen: (roundNumber: number) =>
      invoke<MutationResult>(IPC_CHANNELS.roundReopen, roundNumber),
    enterResult: (input: RoundResultInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundEnterResult, input),
    enterBoardResult: (input: BoardResultInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundEnterBoardResult, input),
    matchForfeit: (input: MatchForfeitInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundMatchForfeit, input),
    saveLineups: (input: SaveLineupsInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundSaveLineups, input),
    acknowledgeWarning: (input: AcknowledgeWarningInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundAcknowledgeWarning, input),
    setAvailability: (input: AvailabilityInput) =>
      invoke<MutationResult>(IPC_CHANNELS.roundSetAvailability, input)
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
      invoke<TournamentSnapshot>(IPC_CHANNELS.backupRestore, fileName),
    delete: (fileName: string) =>
      invoke<DeleteBackupResult>(IPC_CHANNELS.backupDelete, fileName)
  },
  files: {
    exportDatabase: () => invoke<ExportResult | null>(IPC_CHANNELS.exportDatabase),
    importDatabase: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.importDatabase),
    exportJson: () => invoke<ExportResult | null>(IPC_CHANNELS.exportJson),
    importJson: () => invoke<TournamentSnapshot | null>(IPC_CHANNELS.importJson)
  },
  projector: {
    getAdminState: () =>
      invoke<ProjectorAdminState>(IPC_CHANNELS.projectorGetAdminState),
    open: () => invoke<ProjectorAdminState>(IPC_CHANNELS.projectorOpen),
    close: () => invoke<ProjectorAdminState>(IPC_CHANNELS.projectorClose),
    update: (input: ProjectorUpdateInput) =>
      invoke<ProjectorAdminState>(IPC_CHANNELS.projectorUpdate, input),
    onUpdated: (listener) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: ProjectorUpdatedEvent
      ): void => {
        listener(payload)
      }

      ipcRenderer.on(IPC_CHANNELS.projectorUpdated, handler)

      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.projectorUpdated, handler)
      }
    }
  },
  print: {
    exportPdf: (request: PrintRequest) =>
      invoke<PdfExportResult | null>(IPC_CHANNELS.printExportPdf, request)
  }
}

contextBridge.exposeInMainWorld('arbiterDesk', api)

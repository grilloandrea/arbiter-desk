/**
 * Canonical IPC channel names and the narrow bridge exposed to the renderer.
 * Keep this module free of Electron and Node imports.
 */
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
  TournamentRecord,
  TournamentSettingsInput,
  TournamentSnapshot,
  TournamentStatus,
  TournamentUpdatedEvent,
  TransferPlayerInput
} from './domain'
import type {
  PdfExportResult,
  PrintDocument,
  PrintReadyDiagnostics,
  PrintRequest
} from './print'
import type {
  ProjectorAdminState,
  ProjectorSnapshot,
  ProjectorSnapshotRequest,
  ProjectorUpdateInput,
  ProjectorUpdatedEvent
} from './projector'

export const IPC_CHANNELS = {
  health: 'app:health',
  preferencesGet: 'preferences:get',
  preferencesRemoveRecent: 'preferences:removeRecent',
  tournamentCreate: 'tournament:create',
  tournamentOpenDialog: 'tournament:openDialog',
  tournamentOpenRecent: 'tournament:openRecent',
  tournamentReadSettings: 'tournament:readSettings',
  tournamentClose: 'tournament:close',
  tournamentGetSnapshot: 'tournament:getSnapshot',
  tournamentUpdateSettings: 'tournament:updateSettings',
  tournamentSetStatus: 'tournament:setStatus',
  auditList: 'audit:list',
  playerCreate: 'player:create',
  playerUpdate: 'player:update',
  playerDelete: 'player:delete',
  playerReorder: 'player:reorder',
  playerTransfer: 'player:transfer',
  teamCreate: 'team:create',
  teamUpdate: 'team:update',
  teamDelete: 'team:delete',
  teamReorder: 'team:reorder',
  roundGetState: 'round:getState',
  roundGenerate: 'round:generate',
  roundSavePairings: 'round:savePairings',
  roundInvertMatch: 'round:invertMatch',
  roundPublish: 'round:publish',
  roundComplete: 'round:complete',
  roundReopen: 'round:reopen',
  roundEnterResult: 'round:enterResult',
  roundEnterBoardResult: 'round:enterBoardResult',
  roundMatchForfeit: 'round:matchForfeit',
  roundSaveLineups: 'round:saveLineups',
  roundAcknowledgeWarning: 'round:acknowledgeWarning',
  roundSetAvailability: 'round:setAvailability',
  importAnalyze: 'import:analyze',
  importCommit: 'import:commit',
  backupCreate: 'backup:create',
  backupList: 'backup:list',
  backupRestore: 'backup:restore',
  backupDelete: 'backup:delete',
  exportDatabase: 'files:exportDatabase',
  importDatabase: 'files:importDatabase',
  exportJson: 'files:exportJson',
  importJson: 'files:importJson',
  projectorOpen: 'projector:open',
  projectorClose: 'projector:close',
  projectorGetAdminState: 'projector:getAdminState',
  projectorUpdate: 'projector:update',
  projectorGetSnapshot: 'projector:getSnapshot',
  projectorUpdated: 'projector:updated',
  printExportPdf: 'print:exportPdf',
  printGetDocument: 'print:getDocument',
  printReady: 'print:ready',
  tournamentUpdated: 'tournament:updated'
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
  readonly packaged: boolean
  /** Absolute path of the Node-API addon selected by Main (unpacked in packaged builds). */
  readonly nativeModulePath: string | null
  /** Absolute path of the pairing worker entry point (unpacked in packaged builds). */
  readonly pairingWorkerPath: string
  readonly database: DatabaseHealth
}

export interface ExportResult {
  readonly filePath: string
}

export interface CloseResult {
  readonly closed: boolean
}

export interface ArbiterDeskApi {
  readonly getHealth: () => Promise<HealthInfo>
  readonly onTournamentUpdated: (
    listener: (event: TournamentUpdatedEvent) => void
  ) => () => void
  readonly preferences: {
    readonly get: () => Promise<IpcResponse<AppPreferences>>
    readonly removeRecent: (
      recentId: string
    ) => Promise<IpcResponse<RemoveRecentResult>>
  }
  readonly tournament: {
    readonly create: (
      settings: TournamentSettingsInput
    ) => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly openDialog: () => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly openRecent: (
      recentId: string
    ) => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly readSettings: (
      recentId: string
    ) => Promise<IpcResponse<TournamentSettingsInput>>
    readonly close: () => Promise<IpcResponse<CloseResult>>
    readonly getSnapshot: () => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly updateSettings: (
      settings: TournamentSettingsInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly setStatus: (
      status: TournamentStatus
    ) => Promise<IpcResponse<MutationResult>>
  }
  readonly audit: {
    readonly list: (
      request?: AuditListRequest
    ) => Promise<IpcResponse<AuditListResult>>
  }
  readonly players: {
    readonly create: (draft: PlayerDraft) => Promise<IpcResponse<MutationResult>>
    readonly update: (
      input: PlayerUpdateInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly delete: (playerId: string) => Promise<IpcResponse<MutationResult>>
    readonly reorder: (input: ReorderInput) => Promise<IpcResponse<MutationResult>>
    readonly transfer: (
      input: TransferPlayerInput
    ) => Promise<IpcResponse<MutationResult>>
  }
  readonly teams: {
    readonly create: (draft: TeamDraft) => Promise<IpcResponse<MutationResult>>
    readonly update: (
      input: TeamUpdateInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly delete: (teamId: string) => Promise<IpcResponse<MutationResult>>
    readonly reorder: (
      orderedIds: readonly string[]
    ) => Promise<IpcResponse<MutationResult>>
  }
  readonly rounds: {
    readonly getState: (
      request?: RoundStateRequest
    ) => Promise<IpcResponse<RoundManagerState>>
    readonly generate: (
      input: GenerateRoundInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly savePairings: (
      input: SaveDraftPairingsInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly invertMatch: (
      input: InvertMatchInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly publish: (
      roundNumber: number
    ) => Promise<IpcResponse<MutationResult>>
    readonly complete: (
      roundNumber: number
    ) => Promise<IpcResponse<MutationResult>>
    readonly reopen: (
      roundNumber: number
    ) => Promise<IpcResponse<MutationResult>>
    readonly enterResult: (
      input: RoundResultInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly enterBoardResult: (
      input: BoardResultInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly matchForfeit: (
      input: MatchForfeitInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly saveLineups: (
      input: SaveLineupsInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly acknowledgeWarning: (
      input: AcknowledgeWarningInput
    ) => Promise<IpcResponse<MutationResult>>
    readonly setAvailability: (
      input: AvailabilityInput
    ) => Promise<IpcResponse<MutationResult>>
  }
  readonly imports: {
    readonly analyze: () => Promise<IpcResponse<ImportAnalysis | null>>
    readonly commit: (
      request: ImportCommitRequest
    ) => Promise<IpcResponse<ImportReport>>
  }
  readonly backups: {
    readonly create: (
      input: CreateBackupInput
    ) => Promise<IpcResponse<BackupFile>>
    readonly list: () => Promise<IpcResponse<readonly BackupFile[]>>
    readonly restore: (
      fileName: string
    ) => Promise<IpcResponse<TournamentSnapshot>>
    readonly delete: (
      fileName: string
    ) => Promise<IpcResponse<DeleteBackupResult>>
  }
  readonly files: {
    readonly exportDatabase: () => Promise<IpcResponse<ExportResult | null>>
    readonly importDatabase: () => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly exportJson: () => Promise<IpcResponse<ExportResult | null>>
    readonly importJson: () => Promise<IpcResponse<TournamentSnapshot | null>>
  }
  readonly projector: {
    readonly getAdminState: () => Promise<IpcResponse<ProjectorAdminState>>
    readonly open: () => Promise<IpcResponse<ProjectorAdminState>>
    readonly close: () => Promise<IpcResponse<ProjectorAdminState>>
    readonly update: (
      input: ProjectorUpdateInput
    ) => Promise<IpcResponse<ProjectorAdminState>>
    readonly onUpdated: (
      listener: (event: ProjectorUpdatedEvent) => void
    ) => () => void
  }
  readonly print: {
    readonly exportPdf: (
      request: PrintRequest
    ) => Promise<IpcResponse<PdfExportResult | null>>
  }
}

/**
 * Read-only bridge exposed to the projector BrowserWindow. There is no method
 * that can mutate tournament data or application preferences.
 */
export interface ArbiterProjectorApi {
  readonly getSnapshot: (
    request?: ProjectorSnapshotRequest
  ) => Promise<IpcResponse<ProjectorSnapshot>>
  readonly onTournamentUpdated: (
    listener: (event: TournamentUpdatedEvent) => void
  ) => () => void
  readonly onProjectorUpdated: (
    listener: (event: ProjectorUpdatedEvent) => void
  ) => () => void
}

/**
 * Narrow bridge exposed only to the hidden print document window.
 */
export interface ArbiterPrintApi {
  readonly getDocument: () => Promise<IpcResponse<PrintDocument>>
  readonly markReady: (
    diagnostics?: PrintReadyDiagnostics
  ) => Promise<IpcResponse<boolean>>
}

export type { TournamentRecord }

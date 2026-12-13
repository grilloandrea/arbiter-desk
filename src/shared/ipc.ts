/**
 * Canonical IPC channel names and the narrow bridge exposed to the renderer.
 * Keep this module free of Electron and Node imports.
 */
import type {
  AcknowledgeWarningInput,
  AppPreferences,
  AvailabilityInput,
  BackupFile,
  BoardResultInput,
  CreateBackupInput,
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

export const IPC_CHANNELS = {
  health: 'app:health',
  preferencesGet: 'preferences:get',
  tournamentCreate: 'tournament:create',
  tournamentOpenDialog: 'tournament:openDialog',
  tournamentOpenRecent: 'tournament:openRecent',
  tournamentReadSettings: 'tournament:readSettings',
  tournamentClose: 'tournament:close',
  tournamentGetSnapshot: 'tournament:getSnapshot',
  tournamentUpdateSettings: 'tournament:updateSettings',
  tournamentSetStatus: 'tournament:setStatus',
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
  exportDatabase: 'files:exportDatabase',
  importDatabase: 'files:importDatabase',
  exportJson: 'files:exportJson',
  importJson: 'files:importJson',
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
  }
  readonly files: {
    readonly exportDatabase: () => Promise<IpcResponse<ExportResult | null>>
    readonly importDatabase: () => Promise<IpcResponse<TournamentSnapshot | null>>
    readonly exportJson: () => Promise<IpcResponse<ExportResult | null>>
    readonly importJson: () => Promise<IpcResponse<TournamentSnapshot | null>>
  }
}

export type { TournamentRecord }

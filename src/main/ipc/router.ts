import { app, BrowserWindow, ipcMain } from 'electron'
import type { WebContents } from 'electron'
import { IPC_CHANNELS, type HealthInfo } from '../../shared/ipc'
import type { IpcResponse, TournamentUpdatedEvent } from '../../shared/domain'
import { currentNativeBindingPath } from '../db/connection'
import { AppError, toIpcError } from '../errors'
import { broadcastTournamentUpdated } from './broadcast'
import {
  validateAcknowledgeWarning,
  validateAuditListRequest,
  validateAvailability,
  validateBackupInput,
  validateBoardResult,
  validateFileName,
  validateGenerateRound,
  validateId,
  validateImportCommit,
  validateInvertMatch,
  validateMatchForfeit,
  validatePlayerCreate,
  validatePlayerUpdate,
  validatePrintReadyDiagnostics,
  validatePrintRequest,
  validateProjectorSnapshotRequest,
  validateProjectorUpdate,
  validateReorder,
  validateRoundNumber,
  validateRoundResult,
  validateRoundStateRequest,
  validateSaveLineups,
  validateSavePairings,
  validateStatus,
  validateTeamCreate,
  validateTeamUpdate,
  validateTournamentSettings,
  validateTransfer
} from './validation'
import { DialogService } from '../services/dialogService'
import { ImportService } from '../services/importService'
import {
  createDefaultPairingRunner,
  defaultPairingWorkerFile
} from '../services/pairingRunner'
import { PlayerService } from '../services/playerService'
import { PreferencesService } from '../services/preferencesService'
import { PrintService } from '../services/printService'
import { ProjectorService } from '../services/projectorService'
import { RoundService } from '../services/roundService'
import { TeamService } from '../services/teamService'
import { TournamentService } from '../services/tournamentService'
import { TournamentSession } from '../services/tournamentSession'

type SenderGuard = (sender: WebContents) => boolean

async function respond<T>(task: () => Promise<T> | T): Promise<IpcResponse<T>> {
  try {
    return { ok: true, data: await task() }
  } catch (error) {
    return { ok: false, error: toIpcError(error) }
  }
}

function parentWindow(sender: WebContents): BrowserWindow | null {
  return BrowserWindow.fromWebContents(sender)
}

export function registerIpcRouter(
  isTrusted: SenderGuard,
  isAdmin: SenderGuard,
  isPrint: SenderGuard = () => false
): void {
  const session = new TournamentSession()
  const preferences = new PreferencesService(app.getPath('userData'))
  const dialogs = new DialogService(preferences)
  const broadcast = (event: TournamentUpdatedEvent): void => {
    broadcastTournamentUpdated(event)
  }
  const tournaments = new TournamentService(
    session,
    preferences,
    broadcast,
    app.getVersion()
  )
  const players = new PlayerService(session, broadcast)
  const teams = new TeamService(session, broadcast)
  const imports = new ImportService(session, broadcast)
  const rounds = new RoundService(
    session,
    broadcast,
    createDefaultPairingRunner()
  )
  const projector = new ProjectorService(
    session,
    rounds,
    app.getPath('userData')
  )
  const prints = new PrintService(session)

  const trusted = (sender: WebContents): void => {
    if (!isTrusted(sender) || isPrint(sender)) {
      throw new AppError(
        'FORBIDDEN',
        'Rejected IPC call from an untrusted window'
      )
    }
  }

  const admin = (sender: WebContents): void => {
    trusted(sender)

    if (!isAdmin(sender)) {
      throw new AppError(
        'FORBIDDEN',
        'Rejected mutating IPC call from a read-only window'
      )
    }
  }

  const printWindow = (sender: WebContents): void => {
    if (!isPrint(sender)) {
      throw new AppError(
        'FORBIDDEN',
        'Rejected print IPC call from a non-print window'
      )
    }
  }

  ipcMain.handle(IPC_CHANNELS.health, (event): HealthInfo => {
    trusted(event.sender)
    const database = session.status

    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron ?? 'unknown',
      chromeVersion: process.versions.chrome ?? 'unknown',
      nodeVersion: process.versions.node,
      platform: process.platform,
      offline: true,
      packaged: app.isPackaged,
      nativeModulePath: currentNativeBindingPath(),
      pairingWorkerPath: defaultPairingWorkerFile(),
      database: {
        state: database.state,
        journalMode: database.journalMode
      }
    }
  })

  ipcMain.handle(IPC_CHANNELS.preferencesGet, (event) =>
    respond(() => {
      trusted(event.sender)
      return preferences.get()
    })
  )

  ipcMain.handle(IPC_CHANNELS.preferencesRemoveRecent, (event, recentId: unknown) =>
    respond(() => {
      admin(event.sender)
      return preferences.removeRecent(validateId(recentId, 'recentId'))
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentCreate, (event, settingsValue: unknown) =>
    respond(async () => {
      admin(event.sender)
      const settings = validateTournamentSettings(settingsValue)
      const target = await dialogs.chooseNewTournament(
        parentWindow(event.sender),
        settings.name
      )

      return target === null ? null : tournaments.create(settings, target)
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentOpenDialog, (event) =>
    respond(async () => {
      admin(event.sender)
      const target = await dialogs.chooseTournament(parentWindow(event.sender))
      return target === null ? null : tournaments.open(target)
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentOpenRecent, (event, recentId: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.openRecent(validateId(recentId, 'recentId'))
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentReadSettings, (event, recentId: unknown) =>
    respond(() => {
      trusted(event.sender)
      return tournaments.readSettings(validateId(recentId, 'recentId'))
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentClose, (event) =>
    respond(async () => {
      admin(event.sender)
      return { closed: await tournaments.close() }
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentGetSnapshot, (event) =>
    respond(() => {
      trusted(event.sender)
      return tournaments.getSnapshot()
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentUpdateSettings, (event, settingsValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.updateSettings(validateTournamentSettings(settingsValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.tournamentSetStatus, (event, statusValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.setStatus(validateStatus(statusValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.auditList, (event, requestValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.listAudit(validateAuditListRequest(requestValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.playerCreate, (event, draftValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return players.create(validatePlayerCreate(draftValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.playerUpdate, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return players.update(validatePlayerUpdate(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.playerDelete, (event, playerId: unknown) =>
    respond(() => {
      admin(event.sender)
      return players.delete(validateId(playerId, 'playerId'))
    })
  )

  ipcMain.handle(IPC_CHANNELS.playerReorder, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return players.reorder(validateReorder(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.playerTransfer, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return players.transfer(validateTransfer(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.teamCreate, (event, draftValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return teams.create(validateTeamCreate(draftValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.teamUpdate, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return teams.update(validateTeamUpdate(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.teamDelete, (event, teamId: unknown) =>
    respond(() => {
      admin(event.sender)
      return teams.delete(validateId(teamId, 'teamId'))
    })
  )

  ipcMain.handle(IPC_CHANNELS.teamReorder, (event, orderedIds: unknown) =>
    respond(() => {
      admin(event.sender)

      if (!Array.isArray(orderedIds)) {
        throw new Error('orderedIds must be an array')
      }

      return teams.reorder(orderedIds.map((id) => validateId(id, 'teamId')))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundGetState, (event, requestValue: unknown) =>
    respond(() => {
      trusted(event.sender)
      return rounds.getState(validateRoundStateRequest(requestValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundGenerate, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.generate(validateGenerateRound(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundSavePairings, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.savePairings(validateSavePairings(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundInvertMatch, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.invertMatch(validateInvertMatch(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundPublish, (event, roundNumberValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.publish(validateRoundNumber(roundNumberValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundComplete, (event, roundNumberValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.complete(validateRoundNumber(roundNumberValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundReopen, (event, roundNumberValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.reopen(validateRoundNumber(roundNumberValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundEnterResult, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.enterResult(validateRoundResult(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundEnterBoardResult, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.enterBoardResult(validateBoardResult(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundMatchForfeit, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.matchForfeit(validateMatchForfeit(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundSaveLineups, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.saveLineups(validateSaveLineups(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundAcknowledgeWarning, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.acknowledgeWarning(validateAcknowledgeWarning(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.roundSetAvailability, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return rounds.setAvailability(validateAvailability(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.importAnalyze, (event) =>
    respond(async () => {
      admin(event.sender)
      const path = await dialogs.chooseImportFile(parentWindow(event.sender))
      return path === null ? null : imports.analyze(path)
    })
  )

  ipcMain.handle(IPC_CHANNELS.importCommit, (event, requestValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return imports.commit(validateImportCommit(requestValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.backupCreate, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.createBackup(validateBackupInput(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.backupList, (event) =>
    respond(() => {
      trusted(event.sender)
      return tournaments.listBackups()
    })
  )

  ipcMain.handle(IPC_CHANNELS.backupRestore, (event, fileNameValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.restoreBackup(validateFileName(fileNameValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.backupDelete, (event, fileNameValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return tournaments.deleteBackup(validateFileName(fileNameValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.exportDatabase, (event) =>
    respond(async () => {
      admin(event.sender)
      const snapshot = await tournaments.getSnapshot()

      if (snapshot === null) {
        return null
      }

      const target = await dialogs.chooseDatabaseExport(
        parentWindow(event.sender),
        snapshot.tournament.name
      )

      if (target === null) {
        return null
      }

      return { filePath: await tournaments.exportDatabase(target) }
    })
  )

  ipcMain.handle(IPC_CHANNELS.importDatabase, (event) =>
    respond(async () => {
      admin(event.sender)
      const source = await dialogs.chooseDatabaseImport(parentWindow(event.sender))

      if (source === null) {
        return null
      }

      const destination = await dialogs.chooseDatabaseDestination(
        parentWindow(event.sender),
        source
      )

      if (destination === null) {
        return null
      }

      return tournaments.importDatabase(source, destination)
    })
  )

  ipcMain.handle(IPC_CHANNELS.exportJson, (event) =>
    respond(async () => {
      admin(event.sender)
      const snapshot = await tournaments.getSnapshot()

      if (snapshot === null) {
        return null
      }

      const target = await dialogs.chooseJsonExport(
        parentWindow(event.sender),
        snapshot.tournament.name
      )

      if (target === null) {
        return null
      }

      return { filePath: await tournaments.exportJson(target) }
    })
  )

  ipcMain.handle(IPC_CHANNELS.importJson, (event) =>
    respond(async () => {
      admin(event.sender)
      const source = await dialogs.chooseJsonImport(parentWindow(event.sender))

      if (source === null) {
        return null
      }

      const snapshot = await tournaments.getSnapshot()
      const destination = await dialogs.chooseDatabaseExport(
        parentWindow(event.sender),
        snapshot?.tournament.name ?? 'torneo-importato'
      )

      if (destination === null) {
        return null
      }

      return tournaments.importJson(source, destination)
    })
  )

  ipcMain.handle(IPC_CHANNELS.projectorOpen, (event) =>
    respond(() => {
      admin(event.sender)
      return projector.open()
    })
  )

  ipcMain.handle(IPC_CHANNELS.projectorClose, (event) =>
    respond(() => {
      admin(event.sender)
      return projector.close()
    })
  )

  ipcMain.handle(IPC_CHANNELS.projectorGetAdminState, (event) =>
    respond(() => {
      admin(event.sender)
      return projector.getAdminState()
    })
  )

  ipcMain.handle(IPC_CHANNELS.projectorUpdate, (event, inputValue: unknown) =>
    respond(() => {
      admin(event.sender)
      return projector.update(validateProjectorUpdate(inputValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.projectorGetSnapshot, (event, requestValue: unknown) =>
    respond(() => {
      trusted(event.sender)
      return projector.getSnapshot(validateProjectorSnapshotRequest(requestValue))
    })
  )

  ipcMain.handle(IPC_CHANNELS.printExportPdf, (event, requestValue: unknown) =>
    respond(async () => {
      admin(event.sender)
      const request = validatePrintRequest(requestValue)
      const parent = parentWindow(event.sender)

      return prints.exportPdf(request, (suggestedName) =>
        dialogs.choosePdfExport(parent, suggestedName)
      )
    })
  )

  ipcMain.handle(IPC_CHANNELS.printGetDocument, (event) =>
    respond(() => {
      printWindow(event.sender)
      return prints.getDocumentFor(event.sender.id)
    })
  )

  ipcMain.handle(IPC_CHANNELS.printReady, (event, diagnosticsValue: unknown) =>
    respond(() => {
      printWindow(event.sender)
      return prints.markReady(
        event.sender.id,
        validatePrintReadyDiagnostics(diagnosticsValue)
      )
    })
  )
}

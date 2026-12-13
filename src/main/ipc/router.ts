import { app, ipcMain } from 'electron'
import type { WebContents } from 'electron'
import { databaseManager } from '../db/connection'
import { IPC_CHANNELS, type HealthInfo } from '../../shared/ipc'

type SenderValidator = (sender: WebContents) => boolean

export function registerIpcRouter(isTrustedSender: SenderValidator): void {
  ipcMain.handle(IPC_CHANNELS.health, (event): HealthInfo => {
    if (!isTrustedSender(event.sender)) {
      throw new Error('Rejected IPC call from an untrusted window')
    }

    const database = databaseManager.status

    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron ?? 'unknown',
      chromeVersion: process.versions.chrome ?? 'unknown',
      nodeVersion: process.versions.node,
      platform: process.platform,
      offline: true,
      database: {
        state: database.state,
        journalMode: database.journalMode
      }
    }
  })
}

import { BrowserWindow } from 'electron'
import { IPC_CHANNELS } from '../../shared/ipc'
import type { TournamentUpdatedEvent } from '../../shared/domain'
import { isTrustedSender } from '../security/trustedSenders'

/**
 * Sends the committed revision to every trusted renderer. A projector window
 * can receive the event without gaining mutation rights.
 */
export function broadcastTournamentUpdated(event: TournamentUpdatedEvent): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.isDestroyed()) {
      continue
    }

    const contents = window.webContents

    if (!contents.isDestroyed() && isTrustedSender(contents)) {
      contents.send(IPC_CHANNELS.tournamentUpdated, event)
    }
  }
}

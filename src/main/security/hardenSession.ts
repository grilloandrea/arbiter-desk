import { app } from 'electron'
import type { Session } from 'electron'
import { isAllowedNetworkRequest } from './networkPolicy'

function getDevelopmentHost(): string | null {
  if (app.isPackaged) {
    return null
  }

  const rendererUrl = process.env['ELECTRON_RENDERER_URL']

  if (rendererUrl === undefined) {
    return null
  }

  try {
    return new URL(rendererUrl).host
  } catch {
    return null
  }
}

/**
 * Applies the offline/security baseline to a session before any window loads.
 */
export function hardenSession(target: Session): void {
  const developmentHost = getDevelopmentHost()

  target.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })
  target.setPermissionCheckHandler(() => false)
  target.on('will-download', (event) => {
    event.preventDefault()
  })

  target.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      callback({ cancel: !isAllowedNetworkRequest(details.url, developmentHost) })
    }
  )
}

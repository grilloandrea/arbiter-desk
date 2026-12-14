import { app, BrowserWindow, session } from 'electron'
import { databaseManager } from './db/connection'
import { registerIpcRouter } from './ipc/router'
import { hardenSession } from './security/hardenSession'
import {
  isAdminSender,
  isPrintSender,
  isTrustedSender,
  trustSender
} from './security/trustedSenders'
import { createMainWindow } from './windows/mainWindow'

app.setName('ArbiterDesk')
app.setAppUserModelId('com.arbiterdesk.app')

const hasSingleInstanceLock = app.requestSingleInstanceLock()

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  let mainWindow: BrowserWindow | null = null

  const showMainWindow = (): void => {
    if (mainWindow === null) {
      return
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }

    mainWindow.focus()
  }

  app.on('second-instance', showMainWindow)

  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event) => {
      event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => {
      event.preventDefault()
    })
  })

  app.whenReady().then(() => {
    hardenSession(session.defaultSession)
    registerIpcRouter(isTrustedSender, isAdminSender, isPrintSender)

    mainWindow = createMainWindow()
    trustSender(mainWindow.webContents)
    mainWindow.on('closed', () => {
      mainWindow = null
    })

    app.on('activate', () => {
      if (mainWindow === null) {
        mainWindow = createMainWindow()
        trustSender(mainWindow.webContents)
        mainWindow.on('closed', () => {
          mainWindow = null
        })
      }
    })
  }).catch((error: unknown) => {
    console.error('[startup] Unable to start ArbiterDesk', error)
    app.quit()
  })
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  databaseManager.close()
})

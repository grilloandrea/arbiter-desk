import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import { loadRendererPage } from './loadRendererPage'

export function createProjectorWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: 'ArbiterDesk Projector',
    backgroundColor: '#05080c',
    autoHideMenuBar: true,
    frame: true,
    resizable: true,
    movable: true,
    fullscreenable: true,
    webPreferences: {
      preload: join(__dirname, '../preload/projector.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: !app.isPackaged,
      spellcheck: false
    }
  })

  window.once('ready-to-show', () => {
    if (!window.isDestroyed()) {
      window.show()
    }
  })

  loadRendererPage(window, 'projector.html')
  return window
}

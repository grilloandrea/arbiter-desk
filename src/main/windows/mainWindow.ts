import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'

export function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 980,
    minHeight: 700,
    show: false,
    title: 'ArbiterDesk',
    backgroundColor: '#070b10',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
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
    window.show()
  })

  const rendererUrl = process.env['ELECTRON_RENDERER_URL']

  if (!app.isPackaged && rendererUrl !== undefined) {
    void window.loadURL(rendererUrl).catch((error: unknown) => {
      console.error('[window] Unable to load the development renderer', error)
    })
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html')).catch((error: unknown) => {
      console.error('[window] Unable to load the renderer', error)
    })
  }

  return window
}

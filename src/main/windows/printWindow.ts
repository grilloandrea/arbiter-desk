import { BrowserWindow } from 'electron'
import { join } from 'node:path'

/**
 * Hidden local window used only to render an immutable print document and
 * hand it to webContents.printToPDF(). It has no editing UI and no network
 * access beyond the same secure renderer page.
 */
export function createPrintWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 900,
    height: 1200,
    show: false,
    title: 'ArbiterDesk Print',
    backgroundColor: '#ffffff',
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: join(__dirname, '../preload/print.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: false,
      spellcheck: false
    }
  })

  return window
}

import { app, type BrowserWindow } from 'electron'
import { join } from 'node:path'

export type RendererPage = 'index.html' | 'projector.html' | 'print.html'

export function loadRendererPage(window: BrowserWindow, page: RendererPage): void {
  const rendererUrl = process.env['ELECTRON_RENDERER_URL']

  if (!app.isPackaged && rendererUrl !== undefined) {
    const base = rendererUrl.replace(/\/+$/, '')
    const target = page === 'index.html' ? base : `${base}/${page}`

    void window.loadURL(target).catch((error: unknown) => {
      console.error(`[window] Unable to load ${page} from the development renderer`, error)
    })
    return
  }

  void window
    .loadFile(join(__dirname, '../renderer', page))
    .catch((error: unknown) => {
      console.error(`[window] Unable to load ${page}`, error)
    })
}

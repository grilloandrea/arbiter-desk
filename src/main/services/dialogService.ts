import { dialog, type BrowserWindow } from 'electron'
import { basename, dirname, join } from 'node:path'
import type { PreferencesService } from './preferencesService'

function openOptions(filters: Electron.FileFilter[], defaultPath?: string): Electron.OpenDialogOptions {
  return {
    properties: ['openFile'],
    filters,
    ...(defaultPath === undefined ? {} : { defaultPath })
  }
}

async function showOpen(
  parent: BrowserWindow | null,
  filters: Electron.FileFilter[],
  defaultPath?: string
): Promise<string | null> {
  const options = openOptions(filters, defaultPath)
  const result = parent === null
    ? await dialog.showOpenDialog(options)
    : await dialog.showOpenDialog(parent, options)

  return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
}

async function showSave(
  parent: BrowserWindow | null,
  filters: Electron.FileFilter[],
  defaultPath?: string
): Promise<string | null> {
  const options: Electron.SaveDialogOptions = {
    filters,
    ...(defaultPath === undefined ? {} : { defaultPath })
  }
  const result = parent === null
    ? await dialog.showSaveDialog(options)
    : await dialog.showSaveDialog(parent, options)

  return result.canceled || result.filePath === undefined ? null : result.filePath
}

function remember(
  preferences: PreferencesService,
  kind: 'open' | 'export' | 'import',
  filePath: string
): void {
  preferences.setLastDirectory(kind, dirname(filePath))
}

export class DialogService {
  constructor(private readonly preferences: PreferencesService) {}

  async chooseTournament(parent: BrowserWindow | null): Promise<string | null> {
    const path = await showOpen(
      parent,
      [{ name: 'Torneo ArbiterDesk', extensions: ['db'] }],
      this.preferences.get().lastOpenDirectory ?? undefined
    )

    if (path !== null) {
      remember(this.preferences, 'open', path)
    }

    return path
  }

  async chooseNewTournament(
    parent: BrowserWindow | null,
    suggestedName: string
  ): Promise<string | null> {
    const fileName = `${suggestedName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'torneo'}.db`
    const path = await showSave(
      parent,
      [{ name: 'Torneo ArbiterDesk', extensions: ['db'] }],
      this.preferences.get().lastExportDirectory === null
        ? fileName
        : join(this.preferences.get().lastExportDirectory as string, fileName)
    )

    if (path !== null) {
      remember(this.preferences, 'export', path)
    }

    return path
  }

  async chooseImportFile(parent: BrowserWindow | null): Promise<string | null> {
    const path = await showOpen(
      parent,
      [{ name: 'Import iscritti', extensions: ['csv', 'xlsx', 'xls'] }],
      this.preferences.get().lastImportDirectory ?? undefined
    )

    if (path !== null) {
      remember(this.preferences, 'import', path)
    }

    return path
  }

  async chooseDatabaseExport(
    parent: BrowserWindow | null,
    suggestedName: string
  ): Promise<string | null> {
    const fileName = `${suggestedName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'torneo'}.db`
    const path = await showSave(
      parent,
      [{ name: 'Torneo ArbiterDesk', extensions: ['db'] }],
      this.preferences.get().lastExportDirectory === null
        ? fileName
        : join(this.preferences.get().lastExportDirectory as string, fileName)
    )

    if (path !== null) {
      remember(this.preferences, 'export', path)
    }

    return path
  }

  async chooseJsonExport(
    parent: BrowserWindow | null,
    suggestedName: string
  ): Promise<string | null> {
    const fileName = `${suggestedName.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'torneo'}.json`
    const path = await showSave(
      parent,
      [{ name: 'Torneo JSON', extensions: ['json'] }],
      this.preferences.get().lastExportDirectory === null
        ? fileName
        : join(this.preferences.get().lastExportDirectory as string, fileName)
    )

    if (path !== null) {
      remember(this.preferences, 'export', path)
    }

    return path
  }

  async chooseJsonImport(parent: BrowserWindow | null): Promise<string | null> {
    const path = await showOpen(
      parent,
      [{ name: 'Torneo JSON', extensions: ['json'] }],
      this.preferences.get().lastImportDirectory ?? undefined
    )

    if (path !== null) {
      remember(this.preferences, 'import', path)
    }

    return path
  }

  async choosePdfExport(
    parent: BrowserWindow | null,
    suggestedName: string
  ): Promise<string | null> {
    const path = await showSave(
      parent,
      [{ name: 'Documento PDF', extensions: ['pdf'] }],
      this.preferences.get().lastExportDirectory === null
        ? suggestedName
        : join(this.preferences.get().lastExportDirectory as string, suggestedName)
    )

    if (path === null) {
      return null
    }

    const destination = path.toLowerCase().endsWith('.pdf') ? path : `${path}.pdf`
    remember(this.preferences, 'export', destination)
    return destination
  }

  async chooseDatabaseImport(parent: BrowserWindow | null): Promise<string | null> {
    return this.chooseTournament(parent)
  }

  async chooseDatabaseDestination(
    parent: BrowserWindow | null,
    sourcePath: string
  ): Promise<string | null> {
    const base = basename(sourcePath, '.db')
    return this.chooseDatabaseExport(parent, base)
  }
}

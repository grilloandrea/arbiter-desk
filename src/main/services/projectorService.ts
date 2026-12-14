import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BrowserWindow, screen, type Display } from 'electron'
import type {
  ProjectorAdminState,
  ProjectorBounds,
  ProjectorDisplayInfo,
  ProjectorPublicState,
  ProjectorSnapshot,
  ProjectorSnapshotRequest,
  ProjectorTheme,
  ProjectorUpdateInput,
  ProjectorView,
  ProjectorUpdatedEvent
} from '../../shared/projector'
import type { PrintFilter } from '../../shared/print'
import { describePrintFilter, normalizePrintFilter } from '../../core/print/filters'
import { IPC_CHANNELS } from '../../shared/ipc'
import { trustSender, senderRole } from '../security/trustedSenders'
import { createProjectorWindow } from '../windows/projectorWindow'
import type { RoundService } from './roundService'
import type { TournamentSession } from './tournamentSession'

interface StoredProjectorState {
  bounds: ProjectorBounds | null
  displayId: number | null
  fullscreen: boolean
  theme: ProjectorTheme
  autoScroll: boolean
  autoScrollSpeed: number
  view: ProjectorView
  roundNumber: number | null
  filter: PrintFilter
}

const DEFAULT_STATE: StoredProjectorState = {
  bounds: null,
  displayId: null,
  fullscreen: false,
  theme: 'dark',
  autoScroll: false,
  autoScrollSpeed: 24,
  view: 'PAIRINGS',
  roundNumber: null,
  filter: { kind: 'ALL' }
}

function isBounds(value: unknown): value is ProjectorBounds {
  if (value === null || typeof value !== 'object') {
    return false
  }

  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.x === 'number' &&
    typeof candidate.y === 'number' &&
    typeof candidate.width === 'number' &&
    typeof candidate.height === 'number' &&
    Number.isFinite(candidate.x) &&
    Number.isFinite(candidate.y) &&
    Number.isFinite(candidate.width) &&
    Number.isFinite(candidate.height) &&
    candidate.width > 100 &&
    candidate.height > 100
  )
}

function parseFilter(value: unknown): PrintFilter {
  if (value === null || typeof value !== 'object') {
    return { kind: 'ALL' }
  }

  const candidate = value as Record<string, unknown>

  if (candidate.kind === 'FEMALE') return { kind: 'FEMALE' }
  if (
    (candidate.kind === 'UNDER' || candidate.kind === 'OVER') &&
    typeof candidate.ageLimit === 'number' &&
    Number.isInteger(candidate.ageLimit)
  ) {
    return { kind: candidate.kind, ageLimit: candidate.ageLimit }
  }
  if (candidate.kind === 'ELO_BAND') {
    return normalizePrintFilter({
      kind: 'ELO_BAND',
      eloMin:
        typeof candidate.eloMin === 'number' && Number.isInteger(candidate.eloMin)
          ? candidate.eloMin
          : null,
      eloMax:
        typeof candidate.eloMax === 'number' && Number.isInteger(candidate.eloMax)
          ? candidate.eloMax
          : null
    })
  }

  return { kind: 'ALL' }
}

function parseStored(raw: unknown): StoredProjectorState {
  if (raw === null || typeof raw !== 'object') {
    return { ...DEFAULT_STATE, filter: { kind: 'ALL' } }
  }

  const candidate = raw as Record<string, unknown>
  const roundNumber =
    typeof candidate.roundNumber === 'number' &&
    Number.isInteger(candidate.roundNumber) &&
    candidate.roundNumber >= 1
      ? candidate.roundNumber
      : null
  const speed =
    typeof candidate.autoScrollSpeed === 'number' &&
    Number.isInteger(candidate.autoScrollSpeed) &&
    candidate.autoScrollSpeed >= 4 &&
    candidate.autoScrollSpeed <= 300
      ? candidate.autoScrollSpeed
      : DEFAULT_STATE.autoScrollSpeed
  const displayId =
    typeof candidate.displayId === 'number' && Number.isSafeInteger(candidate.displayId)
      ? candidate.displayId
      : null

  return {
    bounds: isBounds(candidate.bounds) ? candidate.bounds : null,
    displayId,
    fullscreen: typeof candidate.fullscreen === 'boolean' ? candidate.fullscreen : false,
    theme: candidate.theme === 'light' ? 'light' : 'dark',
    autoScroll: typeof candidate.autoScroll === 'boolean' ? candidate.autoScroll : false,
    autoScrollSpeed: speed,
    view: candidate.view === 'STANDINGS' ? 'STANDINGS' : 'PAIRINGS',
    roundNumber,
    filter: parseFilter(candidate.filter)
  }
}

function displayLabel(display: Display, index: number, primaryId: number): string {
  const label = display.label?.trim()
  const base = label !== undefined && label !== '' ? label : `Schermo ${index + 1}`
  return display.id === primaryId ? `${base} (principale)` : base
}

/**
 * Owns the second-window projector: persisted screen/bounds/preferences,
 * display selection and the read-only snapshot projection. The window role is
 * PROJECTOR; all mutating APIs live on the ADMIN bridge instead.
 */
export class ProjectorService {
  private readonly filePath: string
  private window: BrowserWindow | null = null
  private boundsTimer: NodeJS.Timeout | null = null
  private applyingWindowPreferences = false

  constructor(
    private readonly session: TournamentSession,
    private readonly rounds: RoundService,
    private readonly userDataDirectory: string
  ) {
    this.filePath = join(userDataDirectory, 'projector.json')
  }

  isOpen(): boolean {
    return this.window !== null && !this.window.isDestroyed()
  }

  private readStored(): StoredProjectorState {
    if (!existsSync(this.filePath)) {
      return { ...DEFAULT_STATE, filter: { kind: 'ALL' } }
    }

    try {
      return parseStored(JSON.parse(readFileSync(this.filePath, 'utf8')))
    } catch {
      return { ...DEFAULT_STATE, filter: { kind: 'ALL' } }
    }
  }

  private writeStored(state: StoredProjectorState): void {
    mkdirSync(this.userDataDirectory, { recursive: true })
    const tempPath = join(this.userDataDirectory, `.projector-${randomUUID()}.tmp`)
    writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8')
    renameSync(tempPath, this.filePath)
  }

  getPublicState(): ProjectorPublicState {
    const stored = this.readStored()

    return {
      view: stored.view,
      roundNumber: stored.roundNumber,
      filter: stored.filter,
      filterLabel: describePrintFilter(stored.filter),
      theme: stored.theme,
      autoScroll: stored.autoScroll,
      autoScrollSpeed: stored.autoScrollSpeed,
      fullscreen: stored.fullscreen,
      displayId: stored.displayId
    }
  }

  getAdminState(): ProjectorAdminState {
    const displays = this.listDisplays()
    const stored = this.readStored()
    const bounds =
      this.isOpen() && this.window !== null && !this.window.isMinimized()
        ? this.window.getBounds()
        : stored.bounds

    return {
      open: this.isOpen(),
      state: this.getPublicState(),
      displays,
      bounds
    }
  }

  private listDisplays(): ProjectorDisplayInfo[] {
    const primary = screen.getPrimaryDisplay()

    return screen.getAllDisplays().map((display, index) => ({
      id: display.id,
      label: displayLabel(display, index, primary.id),
      primary: display.id === primary.id,
      width: display.bounds.width,
      height: display.bounds.height
    }))
  }

  private targetDisplay(stored: StoredProjectorState): Display {
    const displays = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()

    if (stored.displayId !== null) {
      const found = displays.find((display) => display.id === stored.displayId)

      if (found !== undefined) {
        return found
      }
    }

    if (stored.bounds !== null) {
      return screen.getDisplayMatching(stored.bounds)
    }

    const secondary = displays.find((display) => display.id !== primary.id)
    return secondary ?? primary
  }

  private initialBounds(stored: StoredProjectorState, display: Display): ProjectorBounds {
    const area = display.workArea

    if (stored.bounds !== null) {
      const width = Math.min(Math.max(720, stored.bounds.width), area.width)
      const height = Math.min(Math.max(480, stored.bounds.height), area.height)
      const x = Math.min(Math.max(area.x, stored.bounds.x), area.x + area.width - width)
      const y = Math.min(Math.max(area.y, stored.bounds.y), area.y + area.height - height)
      return { x, y, width, height }
    }

    if (screen.getAllDisplays().length > 1 && display.id !== screen.getPrimaryDisplay().id) {
      return {
        x: area.x,
        y: area.y,
        width: area.width,
        height: area.height
      }
    }

    const width = Math.min(1280, area.width)
    const height = Math.min(720, area.height)
    return {
      x: area.x + Math.round((area.width - width) / 2),
      y: area.y + Math.round((area.height - height) / 2),
      width,
      height
    }
  }

  private broadcast(kind: ProjectorUpdatedEvent['kind']): void {
    const event: ProjectorUpdatedEvent = {
      kind,
      open: this.isOpen(),
      state: this.getPublicState()
    }

    for (const window of BrowserWindow.getAllWindows()) {
      if (window.isDestroyed()) {
        continue
      }

      const contents = window.webContents
      const role = senderRole(contents)

      if (
        !contents.isDestroyed() &&
        (role === 'ADMIN' || role === 'PROJECTOR')
      ) {
        contents.send(IPC_CHANNELS.projectorUpdated, event)
      }
    }
  }

  private captureWindowState(): void {
    const window = this.window

    if (window === null || window.isDestroyed()) {
      return
    }

    const stored = this.readStored()

    if (!window.isFullScreen() && !window.isMaximized() && !window.isMinimized()) {
      const bounds = window.getBounds()
      const display = screen.getDisplayMatching(bounds)
      stored.bounds = bounds
      stored.displayId = display.id
      stored.fullscreen = false
    } else {
      stored.fullscreen = window.isFullScreen()
    }

    this.writeStored(stored)
  }

  private scheduleBoundsCapture(): void {
    if (this.applyingWindowPreferences) {
      return
    }

    if (this.boundsTimer !== null) {
      clearTimeout(this.boundsTimer)
    }

    this.boundsTimer = setTimeout(() => {
      this.boundsTimer = null
      this.captureWindowState()
    }, 220)
  }

  private flushBoundsTimer(): void {
    if (this.boundsTimer !== null) {
      clearTimeout(this.boundsTimer)
      this.boundsTimer = null
    }

    this.captureWindowState()
  }

  open(): ProjectorAdminState {
    if (this.window !== null && this.window.isDestroyed()) {
      this.window = null
    }

    if (this.isOpen() && this.window !== null) {
      if (this.window.isMinimized()) {
        this.window.restore()
      }

      this.window.show()
      this.window.focus()
      return this.getAdminState()
    }

    const stored = this.readStored()
    const display = this.targetDisplay(stored)
    const bounds = this.initialBounds(stored, display)
    const window = createProjectorWindow()

    this.window = window
    trustSender(window.webContents, 'PROJECTOR')
    window.setBackgroundColor(stored.theme === 'light' ? '#f8fafc' : '#05080c')
    window.setBounds(bounds)

    if (stored.fullscreen) {
      window.setFullScreen(true)
    }

    window.on('move', () => this.scheduleBoundsCapture())
    window.on('resize', () => this.scheduleBoundsCapture())
    window.on('close', () => this.flushBoundsTimer())
    window.on('enter-full-screen', () => {
      if (this.applyingWindowPreferences) {
        return
      }

      const current = this.readStored()
      current.fullscreen = true
      this.writeStored(current)
      this.broadcast('WINDOW')
    })
    window.on('leave-full-screen', () => {
      if (this.applyingWindowPreferences) {
        return
      }

      const current = this.readStored()
      current.fullscreen = false
      this.writeStored(current)
      this.broadcast('WINDOW')
    })
    window.on('closed', () => {
      if (this.window === window) {
        this.window = null
      }

      this.broadcast('WINDOW')
    })
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') {
        return
      }

      if (input.key === 'F11') {
        event.preventDefault()
        window.setFullScreen(!window.isFullScreen())
      } else if (input.key === 'Escape' && window.isFullScreen()) {
        event.preventDefault()
        window.setFullScreen(false)
      }
    })

    // Persist the initial display choice without clobbering the saved bounds.
    const initial = this.readStored()
    initial.displayId = display.id
    this.writeStored(initial)
    this.broadcast('WINDOW')
    return this.getAdminState()
  }

  close(): ProjectorAdminState {
    const window = this.window

    if (window !== null && !window.isDestroyed()) {
      this.flushBoundsTimer()
      this.window = null
      window.destroy()
      this.broadcast('WINDOW')
    }

    return this.getAdminState()
  }

  update(input: ProjectorUpdateInput): ProjectorAdminState {
    const current = this.readStored()
    const previousDisplayId = current.displayId
    const next: StoredProjectorState = { ...current }

    if (input.view !== undefined) next.view = input.view
    if (input.roundNumber !== undefined) next.roundNumber = input.roundNumber
    if (input.filter !== undefined) next.filter = normalizePrintFilter(input.filter)
    if (input.theme !== undefined) next.theme = input.theme
    if (input.autoScroll !== undefined) next.autoScroll = input.autoScroll
    if (input.autoScrollSpeed !== undefined) next.autoScrollSpeed = input.autoScrollSpeed
    if (input.fullscreen !== undefined) next.fullscreen = input.fullscreen
    if (input.displayId !== undefined) next.displayId = input.displayId

    this.writeStored(next)

    const window = this.window

    if (window !== null && !window.isDestroyed()) {
      window.setBackgroundColor(next.theme === 'light' ? '#f8fafc' : '#05080c')
      const displayChanged =
        input.displayId !== undefined && next.displayId !== previousDisplayId

      if (displayChanged && next.displayId !== null) {
        const display = screen.getAllDisplays().find((entry) => entry.id === next.displayId)

        if (display !== undefined) {
          this.applyingWindowPreferences = true

          try {
            const area = display.workArea

            if (next.fullscreen) {
              window.setBounds(display.bounds)
              window.setFullScreen(true)
            } else {
              if (window.isFullScreen()) {
                window.setFullScreen(false)
              }

              const size = window.getBounds()
              const width = Math.min(Math.max(720, size.width), area.width)
              const height = Math.min(Math.max(480, size.height), area.height)
              window.setBounds({
                x: area.x + Math.round((area.width - width) / 2),
                y: area.y + Math.round((area.height - height) / 2),
                width,
                height
              })
            }
          } finally {
            this.applyingWindowPreferences = false
          }
        }
      }

      if (input.fullscreen !== undefined && window.isFullScreen() !== next.fullscreen) {
        this.applyingWindowPreferences = true

        try {
          if (next.fullscreen) {
            const display = this.targetDisplay(next)
            window.setBounds(display.bounds)
          }

          window.setFullScreen(next.fullscreen)
        } finally {
          this.applyingWindowPreferences = false
        }
      }
    }

    this.broadcast('STATE')
    return this.getAdminState()
  }

  async getSnapshot(request: ProjectorSnapshotRequest = {}): Promise<ProjectorSnapshot> {
    const state = this.getPublicState()
    const scopes = request.scopes

    if (!this.session.isOpen) {
      return {
        tournamentId: null,
        revision: 0,
        state,
        tournament: null,
        rounds: [],
        pairings: null,
        standings: null
      }
    }

    const data = await this.rounds.getProjectorReadModel(
      { roundNumber: state.roundNumber, filter: state.filter },
      scopes
    )
    const snapshot: {
      tournamentId: string
      revision: number
      state: ProjectorPublicState
      tournament?: ProjectorSnapshot['tournament']
      rounds?: ProjectorSnapshot['rounds']
      pairings?: ProjectorSnapshot['pairings']
      standings?: ProjectorSnapshot['standings']
    } = {
      tournamentId: data.tournamentId,
      revision: data.revision,
      state
    }

    if (data.tournament !== undefined) snapshot.tournament = data.tournament
    if (data.rounds !== undefined) snapshot.rounds = data.rounds
    if (data.pairings !== undefined) snapshot.pairings = data.pairings
    if (data.standings !== undefined) snapshot.standings = data.standings
    return snapshot
  }
}

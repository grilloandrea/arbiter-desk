import { contextBridge, ipcRenderer } from 'electron'
import type { ArbiterProjectorApi } from '../shared/ipc'
import type { IpcResponse, TournamentUpdatedEvent } from '../shared/domain'
import type {
  ProjectorSnapshot,
  ProjectorSnapshotRequest,
  ProjectorUpdatedEvent
} from '../shared/projector'

// Channel names are inlined so the sandboxed preload stays a single file with
// no local require() chunks.
const CHANNELS = {
  snapshot: 'projector:getSnapshot',
  tournamentUpdated: 'tournament:updated',
  projectorUpdated: 'projector:updated'
} as const

/**
 * The projector bridge is deliberately read-only: it only asks Main for the
 * current projection and listens to committed events. It exposes no IPC
 * handle, path, database or mutation method.
 */
const api: ArbiterProjectorApi = {
  getSnapshot: (request: ProjectorSnapshotRequest = {}) =>
    ipcRenderer.invoke(CHANNELS.snapshot, request) as Promise<
      IpcResponse<ProjectorSnapshot>
    >,
  onTournamentUpdated: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: TournamentUpdatedEvent
    ): void => {
      listener(payload)
    }

    ipcRenderer.on(CHANNELS.tournamentUpdated, handler)

    return () => {
      ipcRenderer.removeListener(CHANNELS.tournamentUpdated, handler)
    }
  },
  onProjectorUpdated: (listener) => {
    const handler = (
      _event: Electron.IpcRendererEvent,
      payload: ProjectorUpdatedEvent
    ): void => {
      listener(payload)
    }

    ipcRenderer.on(CHANNELS.projectorUpdated, handler)

    return () => {
      ipcRenderer.removeListener(CHANNELS.projectorUpdated, handler)
    }
  }
}

contextBridge.exposeInMainWorld('arbiterProjector', api)

import { contextBridge, ipcRenderer } from 'electron'
import type { ArbiterPrintApi } from '../shared/ipc'
import type { IpcResponse } from '../shared/domain'
import type { PrintDocument, PrintReadyDiagnostics } from '../shared/print'

// Inlined channel names keep the sandboxed preload a single self-contained file.
const CHANNELS = {
  getDocument: 'print:getDocument',
  ready: 'print:ready'
} as const

/**
 * The hidden print window receives one immutable document for the current
 * job and signals when fonts and layout are ready. It has no other API.
 */
const api: ArbiterPrintApi = {
  getDocument: () =>
    ipcRenderer.invoke(CHANNELS.getDocument) as Promise<
      IpcResponse<PrintDocument>
    >,
  markReady: (diagnostics?: PrintReadyDiagnostics) =>
    ipcRenderer.invoke(CHANNELS.ready, diagnostics) as Promise<
      IpcResponse<boolean>
    >
}

contextBridge.exposeInMainWorld('arbiterPrint', api)

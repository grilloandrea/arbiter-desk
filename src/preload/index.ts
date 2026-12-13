import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type ArbiterDeskApi, type HealthInfo } from '../shared/ipc'

const api: ArbiterDeskApi = {
  getHealth: () => ipcRenderer.invoke(IPC_CHANNELS.health) as Promise<HealthInfo>
}

contextBridge.exposeInMainWorld('arbiterDesk', api)

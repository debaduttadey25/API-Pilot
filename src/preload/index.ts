import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel } from '../shared/ipc'
import type { ApiPilotBridge } from './api'

const bridge: ApiPilotBridge = {
  app: {
    getInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo)
  }
}

contextBridge.exposeInMainWorld('apiPilot', bridge)

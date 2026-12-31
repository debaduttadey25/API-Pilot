import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannel } from '../shared/ipc'
import type { ApiPilotBridge } from './api'

const bridge: ApiPilotBridge = {
  app: {
    getInfo: () => ipcRenderer.invoke(IpcChannel.AppGetInfo)
  },
  request: {
    send: (input) => ipcRenderer.invoke(IpcChannel.RequestSend, input),
    cancel: (requestId) => ipcRenderer.invoke(IpcChannel.RequestCancel, { requestId })
  },
  response: {
    save: (requestId) => ipcRenderer.invoke(IpcChannel.ResponseSave, { requestId })
  },
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IpcChannel.ClipboardWrite, { text })
  },
  files: {
    pick: () => ipcRenderer.invoke(IpcChannel.FilePick)
  }
}

contextBridge.exposeInMainWorld('apiPilot', bridge)

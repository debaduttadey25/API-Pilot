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
  library: {
    load: (workspaceId) => ipcRenderer.invoke(IpcChannel.LibraryLoad, { workspaceId }),
    create: (input) => ipcRenderer.invoke(IpcChannel.LibraryCreate, input),
    rename: (kind, id, name) => ipcRenderer.invoke(IpcChannel.LibraryRename, { kind, id, name }),
    remove: (kind, id) => ipcRenderer.invoke(IpcChannel.LibraryDelete, { kind, id })
  },
  saved: {
    get: (id) => ipcRenderer.invoke(IpcChannel.SavedGet, { id }),
    create: (input) => ipcRenderer.invoke(IpcChannel.SavedCreate, input),
    update: (id, draft) => ipcRenderer.invoke(IpcChannel.SavedUpdate, { id, draft }),
    move: (id, collectionId, folderId) =>
      ipcRenderer.invoke(IpcChannel.SavedMove, { id, collectionId, folderId })
  },
  files: {
    pick: () => ipcRenderer.invoke(IpcChannel.FilePick)
  }
}

contextBridge.exposeInMainWorld('apiPilot', bridge)

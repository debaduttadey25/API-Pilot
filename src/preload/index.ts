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
  environments: {
    load: (workspaceId) => ipcRenderer.invoke(IpcChannel.EnvironmentsLoad, { workspaceId }),
    saveVariables: (environmentId, variables) =>
      ipcRenderer.invoke(IpcChannel.VariablesSave, { environmentId, variables })
  },
  session: {
    load: () => ipcRenderer.invoke(IpcChannel.SessionLoad),
    put: (tab) => ipcRenderer.invoke(IpcChannel.SessionPut, tab),
    layout: (layout) => ipcRenderer.invoke(IpcChannel.SessionLayout, layout)
  },
  history: {
    list: (workspaceId) => ipcRenderer.invoke(IpcChannel.HistoryList, { workspaceId }),
    get: (id) => ipcRenderer.invoke(IpcChannel.HistoryGet, { id }),
    remove: (id) => ipcRenderer.invoke(IpcChannel.HistoryDelete, { id }),
    clear: (workspaceId) => ipcRenderer.invoke(IpcChannel.HistoryClear, { workspaceId })
  },
  collections: {
    import: (workspaceId, includeScripts) =>
      ipcRenderer.invoke(IpcChannel.CollectionImport, { workspaceId, includeScripts }),
    export: (collectionId, includeSecrets) =>
      ipcRenderer.invoke(IpcChannel.CollectionExport, { collectionId, includeSecrets })
  },
  files: {
    pick: () => ipcRenderer.invoke(IpcChannel.FilePick)
  }
}

contextBridge.exposeInMainWorld('apiPilot', bridge)

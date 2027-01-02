/** Single source of truth for the IPC surface between renderer and main. */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  RequestSend: 'request:send',
  RequestCancel: 'request:cancel',
  FilePick: 'file:pick',
  ResponseSave: 'response:save',
  ClipboardWrite: 'clipboard:write',
  LibraryLoad: 'library:load',
  LibraryCreate: 'library:create',
  LibraryRename: 'library:rename',
  LibraryDelete: 'library:delete',
  SavedGet: 'saved:get',
  SavedCreate: 'saved:create',
  SavedUpdate: 'saved:update',
  SavedMove: 'saved:move',
  EnvironmentsLoad: 'environments:load',
  VariablesSave: 'environments:save-variables',
  SessionLoad: 'session:load',
  SessionPut: 'session:put-tab',
  SessionLayout: 'session:layout',
  HistoryList: 'history:list',
  HistoryGet: 'history:get',
  HistoryDelete: 'history:delete',
  HistoryClear: 'history:clear',
  CollectionImport: 'collections:import',
  CollectionExport: 'collections:export'
} as const

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel]

export interface AppInfo {
  name: string
  version: string
  platform: string
  versions: { electron: string; chrome: string; node: string }
}

export type IpcErrorCode = 'FORBIDDEN' | 'INVALID_INPUT' | 'REJECTED' | 'INTERNAL'

/** Handlers never reject across the bridge; failures are returned as data. */
export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: IpcErrorCode; message: string } }

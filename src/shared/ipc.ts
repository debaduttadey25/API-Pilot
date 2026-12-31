/** Single source of truth for the IPC surface between renderer and main. */
export const IpcChannel = {
  AppGetInfo: 'app:get-info',
  RequestSend: 'request:send',
  RequestCancel: 'request:cancel',
  FilePick: 'file:pick',
  ResponseSave: 'response:save',
  ClipboardWrite: 'clipboard:write'
} as const

export type IpcChannel = (typeof IpcChannel)[keyof typeof IpcChannel]

export interface AppInfo {
  name: string
  version: string
  platform: string
  versions: { electron: string; chrome: string; node: string }
}

export type IpcErrorCode = 'FORBIDDEN' | 'INVALID_INPUT' | 'INTERNAL'

/** Handlers never reject across the bridge; failures are returned as data. */
export type IpcResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: IpcErrorCode; message: string } }

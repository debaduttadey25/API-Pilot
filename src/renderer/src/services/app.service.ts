import type { AppInfo, IpcResult } from '@shared/ipc'

/** Components talk to services, never to window.apiPilot directly. */
export const appService = {
  getInfo: (): Promise<IpcResult<AppInfo>> => window.apiPilot.app.getInfo()
}

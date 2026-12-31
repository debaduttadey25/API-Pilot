import type { AppInfo, IpcResult } from '../shared/ipc'

/** Everything the renderer is allowed to do. Add one narrow method per operation. */
export interface ApiPilotBridge {
  app: {
    getInfo: () => Promise<IpcResult<AppInfo>>
  }
}

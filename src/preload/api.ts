import type { AppInfo, IpcResult } from '../shared/ipc'
import type { SendRequestInput } from '../shared/request'
import type { PickedFile, SendResult } from '../shared/response'

/** Everything the renderer is allowed to do. Add one narrow method per operation. */
export interface ApiPilotBridge {
  app: {
    getInfo: () => Promise<IpcResult<AppInfo>>
  }
  request: {
    send: (input: SendRequestInput) => Promise<IpcResult<SendResult>>
    cancel: (requestId: string) => Promise<IpcResult<boolean>>
  }
  response: {
    /** Writes the received bytes to a file the user chooses. False if they close the dialog. */
    save: (requestId: string) => Promise<IpcResult<boolean>>
  }
  clipboard: {
    writeText: (text: string) => Promise<IpcResult<void>>
  }
  files: {
    /** Opens the native file dialog. Resolves to null if the user closes it. */
    pick: () => Promise<IpcResult<PickedFile | null>>
  }
}

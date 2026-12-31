import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { IpcChannel } from '../../shared/ipc'
import { cancelRequestSchema, sendRequestSchema } from '../../shared/request'
import type { PickedFile } from '../../shared/response'
import { readPickedFile, registerFile } from '../services/files'
import type { EnvironmentService } from '../services/environment.service'
import type { HistoryService } from '../services/history.service'
import { createRequestService } from '../services/request.service'
import { handle } from './handle'

export function registerRequestIpc(
  isTrustedSender: (url: string) => boolean,
  environments: EnvironmentService,
  history: HistoryService
) {
  const service = createRequestService({
    readFile: readPickedFile,
    userAgent: `APIPilot/${app.getVersion()}`,
    scriptWorker: join(__dirname, 'script-worker.js'),
    environments,
    history
  })

  handle(IpcChannel.RequestSend, sendRequestSchema, isTrustedSender, service.send)
  handle(IpcChannel.RequestCancel, cancelRequestSchema, isTrustedSender, ({ requestId }) =>
    service.cancel(requestId)
  )
  handle(IpcChannel.FilePick, z.undefined(), isTrustedSender, async (): Promise<PickedFile | null> => {
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (!window) return null
    const result = await dialog.showOpenDialog(window, { properties: ['openFile'] })
    const [path] = result.filePaths
    return result.canceled || !path ? null : registerFile(path)
  })

  return service
}

import { app, BrowserWindow, clipboard, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IpcChannel } from '../../shared/ipc'
import { clipboardSchema, saveResponseSchema } from '../../shared/request'
import type { ReceivedBody } from '../services/request.service'
import { handle } from './handle'

export function registerResponseIpc(
  isTrustedSender: (url: string) => boolean,
  received: (requestId: string) => ReceivedBody | undefined
): void {
  handle(IpcChannel.ResponseSave, saveResponseSchema, isTrustedSender, async ({ requestId }) => {
    const body = received(requestId)
    const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
    if (!body || !window) throw new Error('No response to save.')
    const result = await dialog.showSaveDialog(window, {
      defaultPath: join(app.getPath('downloads'), body.fileName)
    })
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath, body.data)
    return true
  })

  handle(IpcChannel.ClipboardWrite, clipboardSchema, isTrustedSender, ({ text }) =>
    clipboard.writeText(text)
  )
}

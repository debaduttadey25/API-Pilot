import { app, BrowserWindow, dialog } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IpcChannel } from '../../shared/ipc'
import { exportCollectionSchema, importCollectionSchema } from '../../shared/transfer'
import { UserError } from '../errors'
import { safeFileName } from '../services/filename'
import type { TransferService } from '../services/transfer.service'
import { handle } from './handle'

const MAX_IMPORT_BYTES = 20 * 1024 * 1024
const FILTERS = [{ name: 'Postman collection', extensions: ['json'] }]

const window = (): BrowserWindow => {
  const found = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0]
  if (!found) throw new Error('No window.')
  return found
}

export function registerTransferIpc(
  trusted: (url: string) => boolean,
  transfer: TransferService
): void {
  handle(IpcChannel.CollectionImport, importCollectionSchema, trusted, async ({ workspaceId, includeScripts }) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window(), {
      properties: ['openFile'],
      filters: FILTERS
    })
    const path = filePaths[0]
    if (canceled || !path) return null
    if ((await stat(path)).size > MAX_IMPORT_BYTES) {
      throw new UserError('Collections over 20 MB cannot be imported.')
    }
    return transfer.importCollection(workspaceId, await readFile(path, 'utf8'), includeScripts)
  })

  handle(IpcChannel.CollectionExport, exportCollectionSchema, trusted, async (input) => {
    const { name, json } = await transfer.exportCollection(input.collectionId, input.includeSecrets)
    const { canceled, filePath } = await dialog.showSaveDialog(window(), {
      defaultPath: join(app.getPath('downloads'), safeFileName(`${name.replace(/[\\/]/g, '_')}.postman_collection.json`)),
      filters: FILTERS
    })
    if (canceled || !filePath) return false
    await writeFile(filePath, json, 'utf8')
    return true
  })
}

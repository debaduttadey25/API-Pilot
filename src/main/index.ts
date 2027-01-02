import { app, BrowserWindow, dialog, Menu } from 'electron'
import { join } from 'node:path'
import { openDatabase } from './database/connection'
import { registerEnvironmentIpc } from './ipc/environment.ipc'
import { registerHistoryIpc } from './ipc/history.ipc'
import { registerLibraryIpc } from './ipc/library.ipc'
import { registerTransferIpc } from './ipc/transfer.ipc'
import { registerAppIpc } from './ipc/app.ipc'
import { registerRequestIpc } from './ipc/request.ipc'
import { registerResponseIpc } from './ipc/response.ipc'
import { registerSessionIpc } from './ipc/session.ipc'
import { createSessionService } from './services/session.service'
import { osSecretCodec } from './services/codec'
import { createDraftStorage } from './services/drafts'
import { createEnvironmentService } from './services/environment.service'
import { pickedFiles } from './services/files'
import { createTransferService } from './services/transfer.service'
import { createHistoryService } from './services/history.service'
import { createLibraryService } from './services/library.service'
import { handleAppProtocol, registerAppScheme } from './protocol'
import { hardenSession, installSecurityGuards } from './security/guards'
import { isTrustedUrl } from './security/policy'
import { createMainWindow } from './window'

// Only honoured in unpackaged builds, so an env var cannot redirect a shipped app.
const devServerUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']

registerAppScheme()
installSecurityGuards(devServerUrl)

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (!window) return
    if (window.isMinimized()) window.restore()
    window.focus()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  void app.whenReady().then(() => {
    // The default menu's accelerators would collide with the app's shortcuts.
    Menu.setApplicationMenu(null)
    hardenSession(devServerUrl)
    handleAppProtocol(join(__dirname, '../renderer'))
    const isTrustedSender = (url: string): boolean => isTrustedUrl(url, devServerUrl)
    registerAppIpc(isTrustedSender)
    const databasePath = join(app.getPath('userData'), 'api-pilot.db')
    try {
      const db = openDatabase(databasePath)
      app.on('will-quit', () => db.close())
      registerLibraryIpc(isTrustedSender, createLibraryService(db, osSecretCodec, pickedFiles))
      const environments = createEnvironmentService(db, osSecretCodec)
      registerEnvironmentIpc(isTrustedSender, environments)
      const drafts = createDraftStorage(osSecretCodec, pickedFiles)
      registerTransferIpc(isTrustedSender, createTransferService(db, drafts, environments))
      const history = createHistoryService(db, drafts)
      registerHistoryIpc(isTrustedSender, history)
      const requests = registerRequestIpc(isTrustedSender, environments, history)
      registerResponseIpc(isTrustedSender, requests.received)
      registerSessionIpc(isTrustedSender, createSessionService(db, osSecretCodec, drafts, requests))
    } catch (error) {
      // The file is left untouched so nothing saved in it is lost.
      dialog.showErrorBox(
        'API Pilot could not open its database',
        `${databasePath}\n\n${(error as Error).message}`
      )
      app.exit(1)
      return
    }
    createMainWindow(devServerUrl)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow(devServerUrl)
    })
  })
}

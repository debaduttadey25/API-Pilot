import { app, BrowserWindow, dialog } from 'electron'
import { join } from 'node:path'
import { APP_ENTRY_URL } from './security/policy'

/** Keep in sync with --color-titlebar / --height-titlebar in globals.css. */
const TITLE_BAR = { color: '#1a1d24', symbolColor: '#e6e8ee', height: 44 }

export function createMainWindow(devServerUrl?: string): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 940,
    minHeight: 600,
    show: false,
    title: 'API Pilot',
    backgroundColor: '#111318',
    // Native caption buttons keep Windows 11 snap layouts and accessibility.
    titleBarStyle: 'hidden',
    titleBarOverlay: TITLE_BAR,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  })

  window.once('ready-to-show', () => window.show())

  // The renderer blocks unloading while there are unsaved changes.
  window.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(window, {
      type: 'warning',
      message: 'You have unsaved changes.',
      buttons: ['Keep editing', 'Discard changes'],
      defaultId: 0,
      cancelId: 0
    })
    if (choice === 1) event.preventDefault()
  })

  if (!app.isPackaged) {
    window.webContents.on('before-input-event', (_event, input) => {
      if (input.type === 'keyDown' && input.key === 'F12') window.webContents.toggleDevTools()
    })
  }

  void window.loadURL(devServerUrl ?? APP_ENTRY_URL)
  return window
}

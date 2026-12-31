import { app, session } from 'electron'
import { contentSecurityPolicy, isTrustedUrl } from './policy'

/** Blocks navigation, new windows, webviews and device permissions for every web contents. */
export function installSecurityGuards(devServerUrl?: string): void {
  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }))
    contents.on('will-navigate', (event, url) => {
      if (!isTrustedUrl(url, devServerUrl)) event.preventDefault()
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}

export function hardenSession(devServerUrl?: string): void {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) =>
    callback(false)
  )
  session.defaultSession.setPermissionCheckHandler(() => false)

  // Packaged builds get the CSP from the app:// handler; the dev server needs it added here.
  if (!devServerUrl) return
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [contentSecurityPolicy(true)]
      }
    })
  })
}

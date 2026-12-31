/** Pure security rules, kept free of Electron imports so they can be unit tested. */
export const APP_SCHEME = 'app'
export const APP_HOST = 'api-pilot'
export const APP_ENTRY_URL = `${APP_SCHEME}://${APP_HOST}/index.html`

/** True only for pages the application itself serves. */
export function isTrustedUrl(url: string, devServerUrl?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol === `${APP_SCHEME}:`) return parsed.host === APP_HOST
  if (!devServerUrl) return false
  return parsed.origin === new URL(devServerUrl).origin
}

export function contentSecurityPolicy(isDev: boolean): string {
  // Vite's dev server needs an inline React refresh preamble and a websocket.
  const script = isDev ? "'self' 'unsafe-inline'" : "'self'"
  const connect = isDev ? "'self' ws://localhost:* ws://127.0.0.1:*" : "'self'"
  return [
    "default-src 'self'",
    `script-src ${script}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connect}`,
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ')
}

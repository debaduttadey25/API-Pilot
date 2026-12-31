import { net, protocol } from 'electron'
import { pathToFileURL } from 'node:url'
import { resolveInside } from './security/paths'
import { APP_HOST, APP_SCHEME, contentSecurityPolicy } from './security/policy'

/** Must run before the app is ready. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }
  ])
}

/** Serves the built renderer from app://api-pilot instead of file://. */
export function handleAppProtocol(rendererRoot: string): void {
  protocol.handle(APP_SCHEME, async (request) => {
    const { host, pathname } = new URL(request.url)
    const file = host === APP_HOST ? resolveInside(rendererRoot, pathname) : null
    if (!file) return new Response('Not found', { status: 404 })

    try {
      const response = await net.fetch(pathToFileURL(file).toString())
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', contentSecurityPolicy(false))
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

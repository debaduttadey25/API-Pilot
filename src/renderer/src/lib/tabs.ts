import type { RequestDraft } from '@shared/request'

/**
 * The saved name, or else the path, which tells requests to one server apart. A bare
 * address keeps its host.
 */
export function tabTitle(name: string | undefined, url: string): string {
  if (name) return name
  const address = url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
  const slash = address.indexOf('/')
  const path = slash < 0 ? '' : address.slice(slash)
  return (path.length > 1 ? path : address.replace(/\/$/, '')) || 'Untitled'
}

/**
 * Row ids and upload tokens change each time a request is loaded, so they are ignored, as is
 * the order of keys.
 */
const fingerprint = (draft: RequestDraft): string =>
  JSON.stringify(draft, (key, value: unknown) => {
    if (key === 'id' || key === 'fileToken') return undefined
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
  })

/** Whether two drafts would send the same thing. */
export const sameRequest = (a: RequestDraft, b: RequestDraft): boolean =>
  fingerprint(a) === fingerprint(b)

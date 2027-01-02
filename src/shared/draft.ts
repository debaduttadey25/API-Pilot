import type { KeyValue, MultipartField, RequestDraft } from './request'

export const newRow = (): KeyValue => ({
  id: crypto.randomUUID(),
  key: '',
  value: '',
  enabled: true
})

export const newField = (): MultipartField => ({ ...newRow(), kind: 'text' })

export const newDraft = (): RequestDraft => ({
  method: 'GET',
  url: '',
  params: [],
  headers: [],
  auth: {
    type: 'none',
    bearerToken: '',
    username: '',
    password: '',
    apiKeyName: '',
    apiKeyValue: '',
    apiKeyIn: 'header'
  },
  body: { type: 'none', json: '', text: '', urlencoded: [], multipart: [] },
  preRequestScript: '',
  testScript: '',
  options: { timeoutMs: 30_000, followRedirects: true, verifyTls: true }
})

export const row = (key: string, value: string, enabled = true): KeyValue => ({
  ...newRow(),
  key,
  value,
  enabled
})

/** Headers whose values are credentials. */
export const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token)$/i

/** `{{TOKEN}}` or `Bearer {{TOKEN}}` names a secret without containing one. */
const onlyReferences = (value: string): boolean =>
  /^\s*(bearer|basic|token)?\s*$/i.test(value.replace(/\{\{[^{}]*\}\}/g, ''))

/** Replaces literal credentials. Secrets typed into the URL or a body cannot be recognised. */
export function redact(draft: RequestDraft, placeholder: string): RequestDraft {
  const hide = (value: string): string => (onlyReferences(value) ? value : placeholder)
  const { auth } = draft
  return {
    ...draft,
    auth: {
      ...auth,
      bearerToken: hide(auth.bearerToken),
      password: hide(auth.password),
      apiKeyValue: hide(auth.apiKeyValue)
    },
    headers: draft.headers.map((h) =>
      SECRET_HEADER.test(h.key.trim()) ? { ...h, value: hide(h.value) } : h
    )
  }
}

/** Applies `fill` to every piece of text that gets sent. */
export function mapDraftText(draft: RequestDraft, fill: (text: string) => string): RequestDraft {
  const rows = <T extends KeyValue>(list: T[]): T[] =>
    list.map((r) => ({ ...r, key: fill(r.key), value: fill(r.value) }))
  const { auth, body } = draft
  return {
    ...draft,
    url: fill(draft.url),
    headers: rows(draft.headers),
    auth: {
      ...auth,
      bearerToken: fill(auth.bearerToken),
      username: fill(auth.username),
      password: fill(auth.password),
      apiKeyName: fill(auth.apiKeyName),
      apiKeyValue: fill(auth.apiKeyValue)
    },
    body: {
      ...body,
      json: fill(body.json),
      text: fill(body.text),
      urlencoded: rows(body.urlencoded),
      multipart: rows(body.multipart)
    }
  }
}

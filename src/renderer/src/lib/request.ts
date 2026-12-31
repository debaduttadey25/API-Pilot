import type { KeyValue, MultipartField, RequestDraft } from '@shared/request'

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

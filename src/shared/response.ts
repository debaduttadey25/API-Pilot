export interface HttpResponse {
  status: number
  statusText: string
  headers: [string, string][]
  body: string
  /** True when the body is not text; `body` is then empty. */
  isBinary: boolean
  /** data: URL, sent only for images small enough to preview. */
  imagePreview?: string
  /** Decompressed bytes received. */
  size: number
  truncated: boolean
  timeMs: number
  finalUrl: string
  redirects: number
}

export type RequestErrorCode =
  | 'INVALID_URL'
  | 'INVALID_JSON'
  | 'INVALID_HEADER'
  | 'CONNECTION_REFUSED'
  | 'DNS'
  | 'TIMEOUT'
  | 'SSL'
  | 'NETWORK'
  | 'CANCELLED'
  | 'TOO_MANY_REDIRECTS'
  | 'FILE'
  | 'SCRIPT'
  | 'UNKNOWN'

export interface RequestError {
  code: RequestErrorCode
  message: string
  detail?: string
}

export interface TestResult {
  name: string
  passed: boolean
  error?: string
}

export type SendResult = {
  tests: TestResult[]
  logs: string[]
  /** A test script failure; the response is still valid. */
  scriptError?: string
  /** `{{names}}` with no value, sent as written. */
  unresolved?: string[]
  /** A script changed the environment, so it needs reloading. */
  variablesChanged?: boolean
} & ({ ok: true; response: HttpResponse } | { ok: false; error: RequestError })

export interface PickedFile {
  token: string
  name: string
  size: number
}

import type { RequestError, RequestErrorCode } from '../../shared/response'

export class RequestFailure extends Error {
  constructor(
    readonly code: RequestErrorCode,
    message: string,
    readonly detail?: string
  ) {
    super(message)
  }
}

const TLS_CODES = [
  'CERT_',
  'ERR_TLS',
  'ERR_SSL',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT',
  'EPROTO'
]

/** Turns a Node networking error into something a person can act on. */
export function toRequestError(error: unknown): RequestError {
  if (error instanceof RequestFailure) {
    return { code: error.code, message: error.message, detail: error.detail }
  }
  const err = error as NodeJS.ErrnoException & { errors?: NodeJS.ErrnoException[] }
  const code = err.code ?? err.errors?.[0]?.code ?? ''
  const detail = [code, err.message || err.errors?.[0]?.message].filter(Boolean).join(': ')

  const result = (type: RequestErrorCode, message: string): RequestError => ({
    code: type,
    message,
    detail
  })

  if (code === 'ECONNREFUSED') {
    return result('CONNECTION_REFUSED', 'Connection refused. Is the server running on that port?')
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') {
    return result('DNS', 'Could not resolve the host name. Check the URL and your network.')
  }
  if (code === 'ETIMEDOUT') return result('TIMEOUT', 'The connection timed out.')
  if (TLS_CODES.some((prefix) => code.startsWith(prefix))) {
    return result(
      'SSL',
      'The TLS connection failed. For a self-signed development certificate, turn off certificate verification under Options.'
    )
  }
  if (['ECONNRESET', 'EPIPE', 'ENETUNREACH', 'EHOSTUNREACH', 'ECONNABORTED'].includes(code)) {
    return result('NETWORK', 'The network connection was interrupted or the host is unreachable.')
  }
  if (code === 'ERR_INVALID_CHAR' || code === 'ERR_INVALID_HTTP_TOKEN') {
    return result('INVALID_HEADER', 'A header name or value contains characters HTTP does not allow.')
  }
  if (code.startsWith('HPE_')) return result('NETWORK', 'The server sent an invalid HTTP response.')
  return result('UNKNOWN', 'The request failed.')
}

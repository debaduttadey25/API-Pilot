import type { RequestDraft } from '../../shared/request'

export interface SecretCodec {
  encrypt: (value: string) => Promise<string>
  decrypt: (value: string) => Promise<string>
}

const SENSITIVE_HEADER = /^(authorization|proxy-authorization|cookie|x-api-key|api-key|x-auth-token)$/i
const AUTH_SECRETS = ['bearerToken', 'password', 'apiKeyValue'] as const

/** Returns a copy of the draft with every credential passed through `transform`. */
export async function mapSecrets(
  draft: RequestDraft,
  transform: (value: string) => Promise<string>
): Promise<RequestDraft> {
  const apply = async (value: string): Promise<string> => (value ? transform(value) : value)

  const auth = { ...draft.auth }
  for (const field of AUTH_SECRETS) auth[field] = await apply(auth[field])

  const headers = []
  for (const header of draft.headers) {
    const secret = SENSITIVE_HEADER.test(header.key.trim())
    headers.push(secret ? { ...header, value: await apply(header.value) } : header)
  }
  return { ...draft, auth, headers }
}

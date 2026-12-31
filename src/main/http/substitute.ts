import type { RequestDraft } from '../../shared/request'
import {
  expansionBudget,
  found,
  interpolate,
  referencedNames,
  type VariableValue
} from '../../shared/variables'
import { RequestFailure } from './errors'

export interface Substitution {
  draft: RequestDraft
  /** Referenced outside the URL but not defined; sent as written. */
  unresolved: string[]
  /** Headers that received a secret, so redirects must not forward them elsewhere. */
  secretHeaders: string[]
}

export function substitute(
  draft: RequestDraft,
  variables: Map<string, VariableValue>
): Substitution {
  const missing = new Set<string>()
  const budget = expansionBudget()
  const lookup = (name: string) => found(variables.get(name))
  const fill = (text: string): string =>
    interpolate(text, lookup, (name) => missing.add(name), budget)

  const usesSecret = (text: string, seen = new Set<string>()): boolean =>
    referencedNames(text).some((name) => {
      if (seen.has(name)) return false
      seen.add(name)
      const variable = variables.get(name)
      if (!variable) return false
      return variable.secret || (!variable.literal && usesSecret(variable.value, seen))
    })

  // A URL with a hole in it would fail confusingly, so name the problem instead.
  const unknownInUrl = new Set<string>()
  const url = interpolate(draft.url, lookup, (name) => unknownInUrl.add(name), budget)
  if (unknownInUrl.size) {
    const names = [...unknownInUrl].join(', ')
    throw new RequestFailure(
      'INVALID_URL',
      `The URL uses undefined variables: ${names}. Check the selected environment.`
    )
  }

  const rows = <T extends { key: string; value: string; enabled: boolean }>(list: T[]): T[] =>
    list.map((row) =>
      row.enabled ? { ...row, key: fill(row.key), value: fill(row.value) } : row
    )

  const { auth, body } = draft
  const active = {
    bearer: auth.type === 'bearer',
    basic: auth.type === 'basic',
    apiKey: auth.type === 'apikey'
  }
  // Only what will actually be sent is filled in, so unused fields raise no warnings.
  const pick = (used: boolean, text: string): string => (used ? fill(text) : text)

  const result: RequestDraft = {
    ...draft,
    url,
    headers: rows(draft.headers),
    auth: {
      ...auth,
      bearerToken: pick(active.bearer, auth.bearerToken),
      username: pick(active.basic, auth.username),
      password: pick(active.basic, auth.password),
      apiKeyName: pick(active.apiKey, auth.apiKeyName),
      apiKeyValue: pick(active.apiKey, auth.apiKeyValue)
    },
    body: {
      ...body,
      json: pick(body.type === 'json', body.json),
      text: pick(body.type === 'text', body.text),
      urlencoded: body.type === 'urlencoded' ? rows(body.urlencoded) : body.urlencoded,
      multipart: body.type === 'multipart' ? rows(body.multipart) : body.multipart
    }
  }

  const secretHeaders = draft.headers
    .filter((h) => h.enabled && usesSecret(h.value))
    .map((h) => fill(h.key).trim())

  return { draft: result, unresolved: [...missing], secretHeaders }
}

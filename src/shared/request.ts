import { z } from 'zod'

export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const
export type HttpMethod = (typeof HTTP_METHODS)[number]

const MAX_TEXT = 5_000_000
const text = z.string().max(MAX_TEXT)
const short = z.string().max(65_536)

const keyValue = z.object({ id: short, key: short, value: short, enabled: z.boolean() })
export type KeyValue = z.infer<typeof keyValue>

const multipartField = keyValue.extend({
  kind: z.enum(['text', 'file']),
  /** Issued by main when the user picks a file. The renderer never supplies a path. */
  fileToken: short.optional(),
  fileName: short.optional()
})
export type MultipartField = z.infer<typeof multipartField>

export const requestDraftSchema = z.object({
  method: z.enum(HTTP_METHODS),
  url: short,
  params: z.array(keyValue).max(500),
  headers: z.array(keyValue).max(500),
  auth: z.object({
    type: z.enum(['none', 'bearer', 'basic', 'apikey']),
    bearerToken: short,
    username: short,
    password: short,
    apiKeyName: short,
    apiKeyValue: short,
    apiKeyIn: z.enum(['header', 'query'])
  }),
  body: z.object({
    type: z.enum(['none', 'json', 'text', 'urlencoded', 'multipart']),
    json: text,
    text,
    urlencoded: z.array(keyValue).max(500),
    multipart: z.array(multipartField).max(100)
  }),
  preRequestScript: z.string().max(100_000),
  testScript: z.string().max(100_000),
  options: z.object({
    timeoutMs: z.number().int().min(0).max(600_000),
    followRedirects: z.boolean(),
    verifyTls: z.boolean()
  })
})
export type RequestDraft = z.infer<typeof requestDraftSchema>

export const sendRequestSchema = z.object({
  requestId: z.string().min(1).max(100),
  draft: requestDraftSchema,
  /** Where `{{variables}}` come from. */
  context: z
    .object({
      workspaceId: z.string().min(1).max(100),
      environmentId: z.string().min(1).max(100).nullable(),
      /** The saved request being run, for history. */
      savedId: z.string().min(1).max(100).nullish()
    })
    .optional()
})
export type SendRequestInput = z.infer<typeof sendRequestSchema>

export const cancelRequestSchema = z.object({ requestId: z.string().min(1).max(100) })

export const saveResponseSchema = z.object({ requestId: z.string().min(1).max(100) })

/** Room for a formatted copy of the largest body that is displayed. */
export const clipboardSchema = z.object({ text: z.string().max(40_000_000) })

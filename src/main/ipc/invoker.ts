import type { z } from 'zod'
import type { IpcResult } from '../../shared/ipc'
import { UserError } from '../errors'

/**
 * The checks every IPC call goes through: trusted sender, valid input, contained errors.
 * Inputs and thrown errors are never logged, since later payloads carry credentials.
 */
export function createInvoker<TInput, TOutput>(
  channel: string,
  schema: z.ZodType<TInput>,
  isTrustedSender: (url: string) => boolean,
  run: (input: TInput) => TOutput | Promise<TOutput>
): (senderUrl: string, raw: unknown) => Promise<IpcResult<TOutput>> {
  return async (senderUrl, raw) => {
    if (!isTrustedSender(senderUrl)) {
      return { ok: false, error: { code: 'FORBIDDEN', message: 'Untrusted sender.' } }
    }
    const parsed = schema.safeParse(raw)
    if (!parsed.success) {
      return { ok: false, error: { code: 'INVALID_INPUT', message: 'Invalid request data.' } }
    }
    try {
      return { ok: true, data: await run(parsed.data) }
    } catch (error) {
      if (error instanceof UserError) {
        return { ok: false, error: { code: 'REJECTED', message: error.message } }
      }
      console.error(`IPC handler failed: ${channel}`)
      return { ok: false, error: { code: 'INTERNAL', message: 'Something went wrong.' } }
    }
  }
}

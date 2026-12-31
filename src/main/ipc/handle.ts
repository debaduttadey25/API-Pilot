import { ipcMain } from 'electron'
import type { z } from 'zod'
import type { IpcChannel, IpcResult } from '../../shared/ipc'
import { createInvoker } from './invoker'

export function handle<TInput, TOutput>(
  channel: IpcChannel,
  schema: z.ZodType<TInput>,
  isTrustedSender: (url: string) => boolean,
  run: (input: TInput) => TOutput | Promise<TOutput>
): void {
  const invoke = createInvoker(channel, schema, isTrustedSender, run)
  ipcMain.handle(channel, (event, raw: unknown): Promise<IpcResult<TOutput>> =>
    invoke(event.senderFrame?.url ?? '', raw)
  )
}

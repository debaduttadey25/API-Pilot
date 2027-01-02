import { z } from 'zod'
import { IpcChannel } from '../../shared/ipc'
import { putTabSchema, tabLayoutSchema } from '../../shared/session'
import type { SessionService } from '../services/session.service'
import { handle } from './handle'

export function registerSessionIpc(
  trusted: (url: string) => boolean,
  session: SessionService
): void {
  handle(IpcChannel.SessionLoad, z.undefined(), trusted, () => session.load())
  handle(IpcChannel.SessionPut, putTabSchema, trusted, (tab) => session.put(tab))
  handle(IpcChannel.SessionLayout, tabLayoutSchema, trusted, (layout) => session.layout(layout))
}

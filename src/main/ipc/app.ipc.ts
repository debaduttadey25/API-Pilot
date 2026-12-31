import { app } from 'electron'
import { z } from 'zod'
import { IpcChannel, type AppInfo } from '../../shared/ipc'
import { handle } from './handle'

export function registerAppIpc(isTrustedSender: (url: string) => boolean): void {
  handle(IpcChannel.AppGetInfo, z.undefined(), isTrustedSender, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    versions: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node
    }
  }))
}

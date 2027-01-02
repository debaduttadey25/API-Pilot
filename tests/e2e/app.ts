import { _electron, type ElectronApplication } from 'playwright-core'

export const launch = (profile: string): Promise<ElectronApplication> =>
  _electron.launch({ args: ['.', `--user-data-dir=${profile}`] })

export async function closeApp(app: ElectronApplication | undefined): Promise<void> {
  await app?.close()
}

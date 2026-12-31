import { _electron, type ElectronApplication } from 'playwright-core'

export const launch = (profile: string): Promise<ElectronApplication> =>
  _electron.launch({ args: ['.', `--user-data-dir=${profile}`] })

/** Closes without waiting on the native "discard changes?" prompt. */
export async function closeApp(app: ElectronApplication | undefined): Promise<void> {
  await app?.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
  })
  await app?.close()
}

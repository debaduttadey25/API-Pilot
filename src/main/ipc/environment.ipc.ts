import { IpcChannel } from '../../shared/ipc'
import { loadEnvironmentsSchema, saveVariablesSchema } from '../../shared/variables'
import type { EnvironmentService } from '../services/environment.service'
import { handle } from './handle'

export function registerEnvironmentIpc(
  trusted: (url: string) => boolean,
  environments: EnvironmentService
): void {
  handle(IpcChannel.EnvironmentsLoad, loadEnvironmentsSchema, trusted, ({ workspaceId }) =>
    environments.load(workspaceId)
  )
  handle(IpcChannel.VariablesSave, saveVariablesSchema, trusted, ({ environmentId, variables }) =>
    environments.save(environmentId, variables)
  )
}

import type { HistoryDetail, HistoryEntry } from '../shared/history'
import type { AppInfo, IpcResult } from '../shared/ipc'
import type {
  CreateNodeInput,
  CreateRequestInput,
  Library,
  NodeKind,
  SavedRequest
} from '../shared/library'
import type { RequestDraft, SendRequestInput } from '../shared/request'
import type { PickedFile, SendResult } from '../shared/response'
import type { PutTabInput, Session, TabLayout } from '../shared/session'
import type { ImportSummary } from '../shared/transfer'
import type { Environments, Variable } from '../shared/variables'

/** Everything the renderer is allowed to do. Add one narrow method per operation. */
export interface ApiPilotBridge {
  app: {
    getInfo: () => Promise<IpcResult<AppInfo>>
  }
  request: {
    send: (input: SendRequestInput) => Promise<IpcResult<SendResult>>
    cancel: (requestId: string) => Promise<IpcResult<boolean>>
  }
  response: {
    /** Writes the received bytes to a file the user chooses. False if they close the dialog. */
    save: (requestId: string) => Promise<IpcResult<boolean>>
  }
  clipboard: {
    writeText: (text: string) => Promise<IpcResult<void>>
  }
  library: {
    load: (workspaceId?: string) => Promise<IpcResult<Library>>
    create: (input: CreateNodeInput) => Promise<IpcResult<string>>
    rename: (kind: NodeKind, id: string, name: string) => Promise<IpcResult<void>>
    remove: (kind: NodeKind, id: string) => Promise<IpcResult<void>>
  }
  saved: {
    get: (id: string) => Promise<IpcResult<SavedRequest>>
    create: (input: CreateRequestInput) => Promise<IpcResult<string>>
    update: (id: string, draft: RequestDraft) => Promise<IpcResult<void>>
    move: (id: string, collectionId: string, folderId: string | null) => Promise<IpcResult<void>>
  }
  environments: {
    load: (workspaceId: string) => Promise<IpcResult<Environments>>
    saveVariables: (environmentId: string, variables: Variable[]) => Promise<IpcResult<void>>
  }
  session: {
    load: () => Promise<IpcResult<Session>>
    put: (tab: PutTabInput) => Promise<IpcResult<void>>
    layout: (layout: TabLayout) => Promise<IpcResult<void>>
  }
  history: {
    list: (workspaceId: string) => Promise<IpcResult<HistoryEntry[]>>
    get: (id: string) => Promise<IpcResult<HistoryDetail>>
    remove: (id: string) => Promise<IpcResult<void>>
    clear: (workspaceId: string) => Promise<IpcResult<void>>
  }
  collections: {
    /** Both show a file dialog; null or false means the user cancelled. */
    import: (workspaceId: string, includeScripts: boolean) => Promise<IpcResult<ImportSummary | null>>
    export: (collectionId: string, includeSecrets: boolean) => Promise<IpcResult<boolean>>
  }
  files: {
    /** Opens the native file dialog. Resolves to null if the user closes it. */
    pick: () => Promise<IpcResult<PickedFile | null>>
  }
}

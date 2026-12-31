import type { MultipartField, RequestDraft } from '../../shared/request'
import { mapSecrets, type SecretCodec } from './secrets'

/** Keeps upload paths in main: they are stored on disk but never sent to the renderer. */
export interface FileRegistry {
  pathFor: (token: string) => string | undefined
  register: (path: string) => string | undefined
}

type StoredField = Omit<MultipartField, 'fileToken'> & { filePath?: string }

/** How a request is written to and read from the database: encrypted, with paths for tokens. */
export function createDraftStorage(codec: SecretCodec, files: FileRegistry) {
  return {
    async serialize(draft: RequestDraft): Promise<string> {
      const sealed = await mapSecrets(draft, codec.encrypt)
      const multipart = sealed.body.multipart.map(({ fileToken, ...field }): StoredField => ({
        ...field,
        filePath: fileToken ? files.pathFor(fileToken) : undefined
      }))
      return JSON.stringify({ ...sealed, body: { ...sealed.body, multipart } })
    },

    async deserialize(data: string): Promise<RequestDraft> {
      const stored = JSON.parse(data) as RequestDraft
      const multipart = (stored.body.multipart as StoredField[]).map(
        ({ filePath, ...field }): MultipartField => ({
          ...field,
          fileToken: filePath ? files.register(filePath) : undefined
        })
      )
      return mapSecrets({ ...stored, body: { ...stored.body, multipart } }, codec.decrypt)
    }
  }
}

export type DraftStorage = ReturnType<typeof createDraftStorage>

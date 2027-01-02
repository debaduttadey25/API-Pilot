import { readFileSync, statSync } from 'node:fs'
import { basename } from 'node:path'
import type { FileContent } from '../http/build'
import { RequestFailure } from '../http/errors'
import type { PickedFile } from '../../shared/response'

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024

/** Paths stay in main; the renderer only ever holds an opaque token. */
const picked = new Map<string, string>()

export function registerFile(path: string): PickedFile {
  const token = crypto.randomUUID()
  picked.set(token, path)
  return { token, name: basename(path), size: statSync(path).size }
}

export const pickedFiles = {
  pathFor: (token: string): string | undefined => picked.get(token),
  /** Re-registers a saved path. A file that has since gone has to be chosen again. */
  register(path: string): string | undefined {
    try {
      return registerFile(path).token
    } catch {
      return undefined
    }
  }
}

export function readPickedFile(token: string): FileContent {
  const path = picked.get(token)
  if (!path) throw new RequestFailure('FILE', 'Choose the file again.')
  try {
    if (statSync(path).size > MAX_UPLOAD_BYTES) {
      throw new RequestFailure('FILE', 'Files over 100 MB are not supported.')
    }
    return { name: basename(path), data: readFileSync(path) }
  } catch (error) {
    if (error instanceof RequestFailure) throw error
    throw new RequestFailure('FILE', `Could not read ${basename(path)}.`)
  }
}

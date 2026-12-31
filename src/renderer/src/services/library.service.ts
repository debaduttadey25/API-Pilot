import type { IpcResult } from '@shared/ipc'

/** Turns a refused call into an exception, so actions can handle failures in one place. */
export async function unwrap<T>(reply: Promise<IpcResult<T>>): Promise<T> {
  const result = await reply
  if (!result.ok) throw new Error(result.error.message)
  return result.data
}

export const libraryApi = () => window.apiPilot.library
export const savedApi = () => window.apiPilot.saved

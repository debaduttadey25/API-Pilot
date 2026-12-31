import { Worker } from 'node:worker_threads'
import type { ScriptInput, ScriptJob, ScriptOutcome, WorkerMessage } from './types'

export type { ScriptOutcome, ScriptRequest } from './types'

const TIME_LIMIT_MS = 2000
const STARTUP_LIMIT_MS = 10_000
/** Lets the engine's own interrupt report first; the kill is the backstop. */
const KILL_GRACE_MS = 500

export interface RunOptions {
  timeLimitMs?: number
  signal?: AbortSignal
}

/**
 * Runs a user script in QuickJS on its own thread. The thread is terminated at the deadline,
 * because the engine cannot interrupt its own long built-in operations.
 */
export function runScript(
  workerPath: string,
  script: string,
  input: ScriptInput,
  { timeLimitMs = TIME_LIMIT_MS, signal }: RunOptions = {}
): Promise<ScriptOutcome> {
  const job: ScriptJob = { script, input, timeLimitMs }
  const failed = (error: string): ScriptOutcome => ({
    tests: [],
    logs: [],
    request: input.request,
    overrides: {},
    changes: [],
    error
  })

  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(failed('Cancelled.'))
    const worker = new Worker(workerPath, { workerData: job })

    let timer: NodeJS.Timeout
    const finish = (outcome: ScriptOutcome): void => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      void worker.terminate()
      resolve(outcome)
    }
    const deadline = (ms: number): void => {
      clearTimeout(timer)
      timer = setTimeout(() => finish(failed('Script took too long.')), ms)
    }
    const abort = (): void => finish(failed('Cancelled.'))

    signal?.addEventListener('abort', abort, { once: true })
    deadline(STARTUP_LIMIT_MS)
    worker.on('message', (message: WorkerMessage) => {
      if (message.type === 'ready') deadline(timeLimitMs + KILL_GRACE_MS)
      else finish(message.outcome)
    })
    worker.on('error', () => finish(failed('The script could not be run.')))
    worker.on('exit', () => finish(failed('The script stopped unexpectedly.')))
  })
}

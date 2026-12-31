import { parentPort, workerData } from 'node:worker_threads'
import { evaluateScript, quickjs } from './engine'
import type { ScriptJob, WorkerMessage } from './types'

const { script, input, timeLimitMs } = workerData as ScriptJob
const post = (message: WorkerMessage): void => parentPort!.postMessage(message)

void (async () => {
  await quickjs()
  // The time limit starts here, so loading the engine does not count against the script.
  post({ type: 'ready' })
  post({ type: 'done', outcome: await evaluateScript(script, input, timeLimitMs) })
})()

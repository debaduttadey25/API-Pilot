import type { HttpResponse, TestResult } from '../../shared/response'

/** The only view of a request a script can read or change. */
export interface ScriptRequest {
  method: string
  url: string
  headers: [string, string][]
  body: string
}

export interface ScriptInput {
  request: ScriptRequest
  response?: HttpResponse
}

export interface ScriptOutcome {
  tests: TestResult[]
  logs: string[]
  request: ScriptRequest
  error?: string
}

export interface ScriptJob {
  script: string
  input: ScriptInput
  timeLimitMs: number
}

export type WorkerMessage = { type: 'ready' } | { type: 'done'; outcome: ScriptOutcome }

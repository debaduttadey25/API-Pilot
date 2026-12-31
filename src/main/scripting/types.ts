import type { HttpResponse, TestResult } from '../../shared/response'

/** The only view of a request a script can read or change. */
export interface ScriptRequest {
  method: string
  url: string
  headers: [string, string][]
  body: string
}

export interface ScriptVariables {
  /** Everything `{{name}}` would resolve to. */
  effective: Record<string, string>
  /** Just the selected environment. */
  environment: Record<string, string>
}

export interface ScriptInput {
  request: ScriptRequest
  variables?: ScriptVariables
  response?: HttpResponse
}

export interface ScriptOutcome {
  tests: TestResult[]
  logs: string[]
  request: ScriptRequest
  /** Set with pm.variables: apply to this send only. */
  overrides: Record<string, string>
  /** Set with pm.environment: to be saved. A null value removes. */
  changes: { name: string; value: string | null }[]
  error?: string
}

export interface ScriptJob {
  script: string
  input: ScriptInput
  timeLimitMs: number
}

export type WorkerMessage = { type: 'ready' } | { type: 'done'; outcome: ScriptOutcome }

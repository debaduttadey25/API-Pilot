import variant from '@jitl/quickjs-wasmfile-release-sync'
import {
  newQuickJSWASMModuleFromVariant,
  shouldInterruptAfterDeadline,
  type QuickJSWASMModule
} from 'quickjs-emscripten-core'
import { PRELUDE } from './prelude'
import type { ScriptInput, ScriptOutcome } from './types'

const MEMORY_LIMIT = 128 * 1024 * 1024

let modulePromise: Promise<QuickJSWASMModule> | undefined
export const quickjs = (): Promise<QuickJSWASMModule> =>
  (modulePromise ??= newQuickJSWASMModuleFromVariant(variant))

/**
 * Runs a user script in a separate JavaScript engine compiled to WebAssembly.
 * No host function or object is exposed: data goes in as JSON and comes out as JSON.
 */
export async function evaluateScript(
  script: string,
  input: ScriptInput,
  timeLimitMs: number
): Promise<ScriptOutcome> {
  const vm = (await quickjs()).newContext()
  const outcome: ScriptOutcome = {
    tests: [],
    logs: [],
    request: input.request,
    overrides: {},
    changes: []
  }
  try {
    vm.runtime.setMemoryLimit(MEMORY_LIMIT)
    vm.runtime.setMaxStackSize(512 * 1024)
    vm.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + timeLimitMs))

    const evaluate = (code: string): unknown => {
      const result = vm.evalCode(code)
      if (result.error) {
        const thrown = vm.dump(result.error) as { name?: string; message?: string } | string
        result.error.dispose()
        const message =
          typeof thrown === 'object' && thrown ? `${thrown.name}: ${thrown.message}` : String(thrown)
        throw new Error(message.includes('interrupted') ? 'Script took too long.' : message)
      }
      const value = vm.dump(result.value) as unknown
      result.value.dispose()
      return value
    }
    const collect = (): void => {
      const raw = evaluate('JSON.stringify({ ...__out, request: __request })') as string
      Object.assign(outcome, JSON.parse(raw) as Partial<ScriptOutcome>)
    }

    evaluate(`const __input = JSON.parse(${JSON.stringify(JSON.stringify(input))})\n${PRELUDE}`)
    try {
      // A block keeps the script's own declarations from colliding with the prelude.
      evaluate(`{\n${script}\n}`)
    } finally {
      collect()
    }
  } catch (error) {
    outcome.error = (error as Error).message
  } finally {
    vm.dispose()
  }
  return outcome
}

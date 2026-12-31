import { describe, expect, it } from 'vitest'
import { runScript } from '../../src/main/scripting/sandbox'
import { SCRIPT_WORKER } from './helpers'

const request = { method: 'GET', url: 'http://h', headers: [], body: '' }
const run = (script: string, timeLimitMs?: number) =>
  runScript(SCRIPT_WORKER, script, { request }, { timeLimitMs })

describe('script sandbox', () => {
  it('has no access to Node, the network or the host', async () => {
    const outcome = await run(
      "console.log([typeof process, typeof require, typeof fetch, typeof setTimeout].join())"
    )
    expect(outcome.logs).toEqual(['undefined,undefined,undefined,undefined'])
    const escape = await run("console.log(typeof this.constructor.constructor('return this.process')())")
    expect(escape.logs).toEqual(['undefined'])
  })

  it('stops endless loops', async () => {
    expect((await run('while (true) {}', 100)).error).toBe('Script took too long.')
  })

  it('kills scripts stuck in built-in operations without blocking the caller', async () => {
    let ticks = 0
    const timer = setInterval(() => ticks++, 100)
    const started = Date.now()
    for (const script of [
      'const a = []; while (true) a.push(new Array(100000).fill(1))',
      'while (true) new Array(1e6).fill(1)',
      '"a".repeat(3e7).split("")'
    ]) {
      expect((await run(script, 500)).error).toBeTruthy()
    }
    clearInterval(timer)
    expect(Date.now() - started).toBeLessThan(8000)
    expect(ticks).toBeGreaterThan(5)
  }, 20_000)

  it('keeps results from before an error and reports syntax errors', async () => {
    const outcome = await run("pm.test('ok', () => {}); nope()")
    expect(outcome.tests).toEqual([{ name: 'ok', passed: true }])
    expect(outcome.error).toContain('nope')
    expect((await run('(')).error).toContain('SyntaxError')
  })

  it('reports request changes', async () => {
    const outcome = await run("pm.request.method = 'post'; pm.request.url += '/x'; pm.request.body = { a: 1 }")
    expect(outcome.request).toMatchObject({ method: 'POST', url: 'http://h/x', body: '{"a":1}' })
  })

  it('does not collide with names the script declares', async () => {
    expect((await run("const __x = 1; const pm2 = 2; let console = 3")).error).toBeUndefined()
  })
})

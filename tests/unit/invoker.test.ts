import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { createInvoker } from '../../src/main/ipc/invoker'

const schema = z.object({ id: z.string() })
const trusted = (url: string): boolean => url === 'app://api-pilot/index.html'

describe('createInvoker', () => {
  it('runs the handler with parsed input', async () => {
    const invoke = createInvoker('t', schema, trusted, ({ id }) => id.toUpperCase())
    expect(await invoke('app://api-pilot/index.html', { id: 'a' })).toEqual({ ok: true, data: 'A' })
  })

  it('refuses untrusted senders without running the handler', async () => {
    const run = vi.fn()
    const invoke = createInvoker('t', schema, trusted, run)
    expect(await invoke('https://evil.test', { id: 'a' })).toMatchObject({
      error: { code: 'FORBIDDEN' }
    })
    expect(run).not.toHaveBeenCalled()
  })

  it('rejects invalid input', async () => {
    const invoke = createInvoker('t', schema, trusted, () => 1)
    expect(await invoke('app://api-pilot/index.html', { id: 5 })).toMatchObject({
      error: { code: 'INVALID_INPUT' }
    })
  })

  it('does not leak thrown error messages', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const invoke = createInvoker('t', schema, trusted, () => {
      throw new Error('Bearer secret-token')
    })
    const result = await invoke('app://api-pilot/index.html', { id: 'a' })
    expect(JSON.stringify([result, log.mock.calls])).not.toContain('secret-token')
    log.mockRestore()
  })
})

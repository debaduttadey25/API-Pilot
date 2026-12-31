import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let app: ElectronApplication
let page: Page
let userData: string
const consoleErrors: string[] = []

beforeAll(async () => {
  // Isolated profile so tests never touch real user data.
  userData = mkdtempSync(join(tmpdir(), 'api-pilot-e2e-'))
  app = await _electron.launch({ args: ['.', `--user-data-dir=${userData}`] })
  page = await app.firstWindow()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  await page.reload()
  await page.getByText('Chromium').waitFor()
  await page.screenshot({ path: 'test-results/shell.png' })
})

afterAll(async () => {
  await app?.close()
  rmSync(userData, { recursive: true, force: true })
})

describe('application shell', () => {
  it('serves the renderer from the app scheme without console errors', () => {
    expect(page.url()).toBe('app://api-pilot/index.html')
    expect(consoleErrors).toEqual([])
  })

  it('keeps Node out of the renderer and exposes only the bridge', async () => {
    const globals = await page.evaluate(() => ({
      require: typeof (globalThis as Record<string, unknown>)['require'],
      process: typeof (globalThis as Record<string, unknown>)['process'],
      bridge: Object.keys((globalThis as unknown as { apiPilot: object }).apiPilot)
    }))
    expect(globals).toEqual({ require: 'undefined', process: 'undefined', bridge: ['app'] })
  })

  it('blocks navigation and new windows', async () => {
    const opened = await page.evaluate("window.open('https://example.com') === null")
    expect(opened).toBe(true)
    await page.evaluate("location.href = 'https://example.com'")
    await page.waitForTimeout(500)
    expect(page.url()).toBe('app://api-pilot/index.html')
  })
})

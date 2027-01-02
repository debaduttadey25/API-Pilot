import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeApp } from './app'
import { PNG, startServer, type TestServer } from '../unit/helpers'

let app: ElectronApplication
let page: Page
let server: TestServer
let dir: string
const consoleErrors: string[] = []

beforeAll(async () => {
  server = await startServer()
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-e2e-'))
  app = await _electron.launch({ args: ['.', `--user-data-dir=${join(dir, 'profile')}`] })
  page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  await page.getByLabel('Request URL').waitFor()
  // Keep the tests away from the real clipboard and file dialogs.
  await app.evaluate(({ clipboard, dialog }, target) => {
    const store = globalThis as unknown as { copied: string; suggested: string }
    clipboard.writeText = (async (text: string) => {
      store.copied = text
    }) as typeof clipboard.writeText
    dialog.showSaveDialog = (async (_window: unknown, options: { defaultPath: string }) => {
      store.suggested = options.defaultPath
      return { canceled: false, filePath: target }
    }) as unknown as typeof dialog.showSaveDialog
  }, join(dir, 'saved.bin'))
})

afterAll(async () => {
  await closeApp(app)
  await server?.close()
  rmSync(dir, { recursive: true, force: true })
})

const region = () => page.getByRole('region', { name: 'Response' })
const tab = (name: string | RegExp) => region().getByRole('tab', { name })
const body = () => page.getByLabel('Response body')
const fromMain = (key: 'copied' | 'suggested') =>
  app.evaluate((_electron, k) => (globalThis as unknown as Record<string, string>)[k], key)

async function get(path: string): Promise<void> {
  await page.getByLabel('Request URL').fill(server.url + path)
  await page.getByLabel('Request URL').press('Enter')
  await page.getByTestId('status').waitFor()
}

describe('response viewer', () => {
  it('formats JSON without losing precision, and shows it raw', async () => {
    await get('/bigid')
    await body().getByText('9007199254740993').waitFor()
    expect(await region().locator('.cm-line').count()).toBeGreaterThan(5)
    await page.screenshot({ path: 'test-results/pretty.png' })
    await tab('Raw').click()
    expect(await region().locator('.cm-line').count()).toBe(1)
  })

  it('lists and filters headers, and parses cookies', async () => {
    await tab(/Headers/).click()
    await page.getByLabel('Filter headers').fill('x-trace')
    const rows = page.getByRole('table', { name: 'Response headers' }).getByRole('row')
    expect(await rows.count()).toBe(1)
    await tab('Cookies (2)').click()
    const cookies = page.getByRole('table', { name: 'Response cookies' })
    await cookies.getByText('HttpOnly, SameSite=Lax').waitFor()
    await page.screenshot({ path: 'test-results/cookies.png' })
  })

  it('searches, including with Ctrl+F from outside the viewer', async () => {
    await page.getByLabel('Request URL').click()
    await page.keyboard.press('Control+f')
    await region().locator('input[name=search]').fill('needle')
    await region().locator('input[name=search]').press('Enter')
    await region().locator('.cm-searchMatch').first().waitFor()
    await page.screenshot({ path: 'test-results/find.png' })
  })

  it('copies what is shown and saves the exact bytes', async () => {
    await tab('Pretty').click()
    await page.getByRole('button', { name: 'Copy response' }).click()
    await region().getByText('Copied').waitFor()
    expect(await fromMain('copied')).toContain('"id": 9007199254740993,\n')
    await tab('Raw').click()
    await page.getByRole('button', { name: 'Copy response' }).click()
    await expect.poll(() => fromMain('copied')).toMatch(/^\{"id":9007199254740993,"tags"/)

    await get('/png')
    await page.getByRole('button', { name: 'Download response' }).click()
    await region().getByText('Saved').waitFor()
    expect(readFileSync(join(dir, 'saved.bin')).equals(PNG)).toBe(true)
    expect(await fromMain('suggested')).toMatch(/png\.png$/)
  })

  it('previews images', async () => {
    await tab('Preview').click()
    const image = page.getByRole('img', { name: 'Response preview' })
    await expect.poll(() => image.evaluate((el) => (el as unknown as { naturalWidth: number }).naturalWidth)).toBe(1)
  })

  it('previews HTML without running it or letting it call out', async () => {
    expect(consoleErrors).toEqual([])
    await get('/hostile')
    const frame = page.frameLocator('iframe[title="HTML preview"]')
    await frame.getByText('Preview heading').waitFor()
    await page.waitForTimeout(1500)
    await page.screenshot({ path: 'test-results/preview.png' })
    expect(server.hits.filter((path) => path.startsWith('/canary'))).toEqual([])
    expect(await page.title()).toBe('API Pilot')
    // Blocked resources are reported to the console, which is expected here.
    consoleErrors.length = 0
  })

  it('stays responsive with a large JSON response', async () => {
    await tab('Pretty').click()
    const started = Date.now()
    await get('/bigjson')
    await body().getByText('item-0').first().waitFor()
    const elapsed = Date.now() - started
    process.stdout.write(`large response: ${await region().getByText(/MB$/).textContent()} shown in ${elapsed} ms\n`)
    expect(elapsed).toBeLessThan(8000)
    // Only the visible lines are in the page.
    expect(await region().locator('.cm-line').count()).toBeLessThan(300)
    await tab('Raw').click()
    await body().getByText('item-0').first().waitFor()
    expect(consoleErrors).toEqual([])
  })
})

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { ElectronApplication, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startServer, type TestServer } from '../unit/helpers'
import { closeApp, launch } from './app'

let app: ElectronApplication
let page: Page
let server: TestServer
let dir: string
const consoleErrors: string[] = []

async function start(): Promise<void> {
  app = await launch(join(dir, 'profile'))
  page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  await page.getByRole('button', { name: 'Workspace' }).waitFor()
}

beforeAll(async () => {
  server = await startServer()
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-e2e-'))
  await start()
})
afterAll(async () => {
  await closeApp(app)
  await server?.close()
  rmSync(dir, { recursive: true, force: true })
})

const url = () => page.getByLabel('Request URL')
const open = () => page.getByRole('tablist', { name: 'Open requests' }).getByRole('tab')
const body = () => page.getByLabel('Response body')

describe('request tabs', () => {
  it('keeps the request and response of each tab', async () => {
    await url().fill(`${server.url}/echo?tab=one`)
    await url().press('Enter')
    await body().getByText('tab=one').first().waitFor()

    await page.getByRole('button', { name: 'New tab' }).click()
    await page.getByText('No response').waitFor()
    await url().fill(`${server.url}/echo?tab=two`)
    await url().press('Enter')
    await body().getByText('tab=two').first().waitFor()

    await open().first().click()
    expect(await url().inputValue()).toBe(`${server.url}/echo?tab=one`)
    expect(await body().textContent()).toContain('tab=one')
    await page.screenshot({ path: 'test-results/tabs.png' })
  })

  it('lets a slow call finish in the background while another is used', async () => {
    await page.keyboard.press('Control+t')
    await url().fill(`${server.url}/slow`)
    await url().press('Enter')
    await page.getByLabel('Sending').waitFor()

    await open().first().click()
    // This tab is not busy: it can send while the slow one is still waiting.
    await page.getByRole('button', { name: 'Send' }).click()
    await body().getByText('tab=one').first().waitFor()
    expect(await page.getByLabel('Sending').count()).toBe(1)

    await page.getByLabel('Sending').waitFor({ state: 'detached', timeout: 20_000 })
    expect(await url().inputValue()).toContain('tab=one')
    await open().last().click()
    await page.getByTestId('status').getByText('200').waitFor()
  })

  it('goes to the open tab from History instead of adding another', async () => {
    await page.keyboard.press('Control+h')
    const entry = (text: string) =>
      page.locator('aside li').filter({ hasText: text }).first().locator('button').first()
    const before = await open().count()

    await entry('tab=one').click()
    await expect.poll(() => url().inputValue()).toContain('tab=one')
    await entry('tab=two').click()
    await expect.poll(() => url().inputValue()).toContain('tab=two')
    expect(await open().count()).toBe(before)

    // With its tab gone, the first click opens one and the next click reuses it.
    await page.getByRole('button', { name: /^Close .*tab=two$/ }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click()
    await entry('tab=two').click()
    await expect.poll(() => open().count()).toBe(before)
    await url().fill(`${server.url}/echo?tab=edited`)
    await open().first().click()
    await entry('tab=two').click()
    await expect.poll(() => url().inputValue()).toContain('tab=edited')
    expect(await open().count()).toBe(before)
    await url().fill(`${server.url}/echo?tab=two`)
  })

  it('brings tabs and responses back after a restart, encrypted on disk', async () => {
    await open().first().click()
    await url().fill(`${server.url}/echo?tab=one&token=kept-secret`)
    await page.getByRole('button', { name: 'Send' }).click()
    await body().getByText('kept-secret').first().waitFor()
    const before = await open().count()
    await closeApp(app)

    const profile = join(dir, 'profile')
    const db = new DatabaseSync(join(profile, 'api-pilot.db'))
    const rows = JSON.stringify(db.prepare('SELECT * FROM open_tabs').all())
    db.close()
    expect(rows).not.toContain('kept-secret')

    await start()
    await expect.poll(() => open().count()).toBe(before)
    expect(await url().inputValue()).toContain('kept-secret')
    await body().getByText('kept-secret').first().waitFor()
    await page.getByTestId('status').getByText('200').waitFor()
    await page.screenshot({ path: 'test-results/restored.png' })
  })

  it('closes a tab with its button and shows the neighbour', async () => {
    const before = await open().count()
    await open().last().click()
    await page.getByRole('button', { name: /^Close .*\/slow$/ }).click()
    // An edited, unsaved request is confirmed first.
    await page.getByRole('dialog').getByRole('button', { name: 'Discard' }).click()
    await expect.poll(() => open().count()).toBe(before - 1)
    expect(await url().inputValue()).toContain('tab=two')
    expect(consoleErrors).toEqual([])
  })
})

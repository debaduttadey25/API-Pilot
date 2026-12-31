import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
const sidebar = () => page.locator('aside')
const entries = () => sidebar().getByRole('listitem')
const unsaved = () => page.getByRole('img', { name: 'Unsaved changes' })

async function send(path: string): Promise<void> {
  await url().fill(server.url + path)
  await url().press('Enter')
  await page.getByTestId('status').waitFor()
}

describe('request history', () => {
  it('lists sent requests with status and time, newest first', async () => {
    await page.keyboard.press('Control+h')
    await send('/echo?n=1')
    await send('/missing')
    await expect.poll(() => entries().count()).toBe(2)
    const first = (await entries().first().textContent())!
    expect(first).toContain('/missing')
    expect(first).toContain('404')
    expect(first).toMatch(/\d+ ms/)
    await sidebar().getByRole('heading', { name: 'Today' }).waitFor()
    await page.screenshot({ path: 'test-results/history.png' })
  })

  it('searches and filters by method', async () => {
    await page.getByLabel('Search history').fill('echo')
    await expect.poll(() => entries().count()).toBe(1)
    await page.getByLabel('Search history').fill('')
    await page.getByRole('combobox', { name: 'Filter by method' }).click()
    await page.getByRole('option', { name: 'POST' }).click()
    await sidebar().getByText('Nothing matches.').waitFor()
    await page.getByRole('combobox', { name: 'Filter by method' }).click()
    await page.getByRole('option', { name: 'All methods' }).click()
  })

  it('opens an old request after a restart without marking it unsaved', async () => {
    await closeApp(app)
    await start()
    await page.keyboard.press('Control+h')
    await entries().filter({ hasText: '/echo' }).locator('button').first().click()
    await expect.poll(() => url().inputValue()).toBe(`${server.url}/echo?n=1`)
    expect(await unsaved().count()).toBe(0)
  })

  it('runs a request again', async () => {
    const before = server.hits.length
    const row = entries().filter({ hasText: '/missing' })
    await row.hover()
    await row.getByRole('button', { name: 'Run again' }).click()
    await expect.poll(() => server.hits.length).toBe(before + 1)
    await expect.poll(() => entries().count()).toBe(3)
    expect(await url().inputValue()).toBe(`${server.url}/missing`)
  })

  it('deletes one entry, then clears the rest after confirming', async () => {
    const row = entries().first()
    await row.hover()
    await row.getByRole('button', { name: 'Delete entry' }).click()
    await expect.poll(() => entries().count()).toBe(2)

    await page.getByRole('button', { name: 'Clear history' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Clear' }).click()
    await sidebar().getByText('No history').waitFor()
    expect(consoleErrors.filter((e) => !e.includes('404'))).toEqual([])
  })
})

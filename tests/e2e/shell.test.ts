import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeApp } from './app'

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
  await page.getByRole('heading', { name: 'Collections' }).waitFor()
})

afterAll(async () => {
  await closeApp(app)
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
    expect(globals).toEqual({ require: 'undefined', process: 'undefined', bridge: ['app', 'request', 'response', 'clipboard', 'library', 'saved', 'environments', 'session', 'history', 'collections', 'files'] })
  })

})

describe('layout and navigation', () => {
  const sidebar = () => page.locator('aside')
  const sidebarTitle = () => sidebar().getByRole('heading')
  const sidebarWidth = async () => (await sidebar().boundingBox())!.width
  const rail = (name: string) => page.getByRole('navigation').getByRole('button', { name })

  it('switches sections from the activity bar and hides on a second click', async () => {
    await page.screenshot({ path: 'test-results/shell.png' })
    for (const name of ['History', 'Environments', 'Variables', 'Collections']) {
      await rail(name).click()
      expect(await sidebarTitle().textContent()).toBe(name)
    }
    await rail('Collections').click()
    await sidebar().waitFor({ state: 'detached' })
    await rail('Collections').click()
    await sidebar().waitFor()
  })

  it('handles Ctrl+H and Ctrl+B', async () => {
    await page.keyboard.press('Control+h')
    expect(await sidebarTitle().textContent()).toBe('History')
    await page.keyboard.press('Control+b')
    await sidebar().waitFor({ state: 'detached' })
    await page.keyboard.press('Control+b')
    await sidebar().waitFor()
  })

  it('runs a command from search', async () => {
    await page.keyboard.press('Control+k')
    await page.getByPlaceholder('Search requests and commands…').fill('variab')
    await page.screenshot({ path: 'test-results/search.png' })
    await page.keyboard.press('Enter')
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    expect(await sidebarTitle().textContent()).toBe('Variables')
  })

  it('shows runtime versions in settings', async () => {
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByRole('dialog').getByText('Chromium').waitFor()
    await page.screenshot({ path: 'test-results/settings.png' })
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'detached' })
  })

  it('resizes the sidebar, remembers the layout and resets it', async () => {
    const handle = (await page.getByRole('separator', { name: 'Resize sidebar' }).boundingBox())!
    const y = handle.y + 100
    await page.mouse.move(handle.x, y)
    await page.mouse.down()
    await page.mouse.move(handle.x + 100, y, { steps: 5 })
    await page.mouse.up()
    const widened = await sidebarWidth()
    expect(widened).toBeGreaterThan(340)

    await page.getByRole('button', { name: 'Split side by side' }).click()
    await page.screenshot({ path: 'test-results/side-by-side.png' })
    await page.reload()
    await sidebar().waitFor()
    expect(Math.abs((await sidebarWidth()) - widened)).toBeLessThan(3)
    await page.getByRole('button', { name: 'Split top and bottom' }).waitFor()

    await page.keyboard.press('Control+,')
    await page.getByRole('button', { name: 'Reset layout' }).click()
    await page.keyboard.press('Escape')
    await expect.poll(sidebarWidth).toBeLessThan(265)
    await page.getByRole('button', { name: 'Split side by side' }).waitFor()
    expect(consoleErrors).toEqual([])
  })
})

// Last: Playwright keeps waiting on the navigation the app cancels.
describe('navigation guards', () => {
  it('blocks navigation and new windows', async () => {
    const opened = await page.evaluate("window.open('https://example.com') === null")
    expect(opened).toBe(true)
    await page.evaluate("location.href = 'https://example.com'")
    await page.waitForTimeout(500)
    expect(page.url()).toBe('app://api-pilot/index.html')
  })
})

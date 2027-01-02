import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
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
  await page.getByRole('button', { name: 'Environment', exact: true }).waitFor()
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

const dialog = () => page.getByRole('dialog')
const url = () => page.getByLabel('Request URL')
const selector = () => page.getByRole('button', { name: 'Environment', exact: true })
const rail = (name: string) => page.getByRole('navigation').getByRole('button', { name })

async function fillVariable(n: number, name: string, value: string, secret = false): Promise<void> {
  await dialog().getByLabel(`variable ${n} name`).fill(name)
  if (secret) await dialog().getByLabel(`variable ${n} is secret`).click()
  await dialog().getByLabel(`variable ${n} value`, { exact: true }).fill(value)
}

async function send(): Promise<void> {
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByTestId('status').waitFor()
}

describe('environments', () => {
  it('creates an environment and edits its variables', async () => {
    await rail('Environments').click()
    await page.getByRole('button', { name: 'New environment' }).click()
    await dialog().getByLabel('Name', { exact: true }).fill('Development')
    await dialog().getByRole('button', { name: 'OK' }).click()
    await selector().getByText('Development').waitFor()

    // The row's accessible name starts with "Active", so find it by its list item.
    await page.getByRole('listitem', { name: 'Development' }).getByRole('button').first().click()
    await fillVariable(1, 'BASE_URL', server.url)
    await dialog().getByRole('button', { name: 'Add variable' }).click()
    await fillVariable(2, 'API_TOKEN', 'env-secret-value', true)
    // Edits are not thrown away by a stray Escape.
    await page.keyboard.press('Escape')
    await page.screenshot({ path: 'test-results/variables-editor.png' })
    await dialog().getByRole('button', { name: 'Save' }).click()
    await dialog().waitFor({ state: 'detached' })
  })

  it('previews and sends with variables, keeping the secret masked', async () => {
    await url().fill('{{BASE_URL}}/echo?t={{API_TOKEN}}')
    expect(await page.getByTestId('resolved-url').textContent()).toBe(`${server.url}/echo?t=••••••`)
    await url().fill('{{BASE_URL}}/echo')
    await page.getByRole('tab', { name: /Authorization/ }).click()
    await page.getByRole('combobox', { name: 'Authorization type' }).click()
    await page.getByRole('option', { name: 'Bearer Token' }).click()
    await page.getByLabel('Token', { exact: true }).fill('{{API_TOKEN}}')
    await send()
    expect(await page.getByLabel('Response body').textContent()).toContain('Bearer env-secret-value')
  })

  it('saves what a test script sets and shows it under Variables', async () => {
    await page.getByRole('region', { name: 'Request' }).getByRole('tab', { name: 'Tests' }).click()
    await page.getByLabel('Test script').click()
    await page.keyboard.insertText("pm.environment.set('USER_ID', 'u-42')")
    await send()
    await rail('Variables').click()
    const list = page.getByRole('list', { name: 'Variables in effect' })
    await list.getByText('u-42').waitFor()
    expect(await list.textContent()).not.toContain('env-secret-value')
    await page.screenshot({ path: 'test-results/variables.png' })
  })

  it('warns when the URL uses an unknown variable', async () => {
    await url().fill('{{MISSING}}/x')
    expect(await page.getByTestId('resolved-url').textContent()).toBe('Undefined: MISSING')
  })

  it('keeps the environment and selection after a restart, encrypted', async () => {
    await closeApp(app)
    const profile = join(dir, 'profile')
    const stored = readdirSync(profile)
      .filter((f) => f.startsWith('api-pilot.db'))
      .map((f) => readFileSync(join(profile, f), 'latin1'))
      .join('')
    expect(stored).toContain('BASE_URL')
    expect(stored).not.toContain('env-secret-value')

    await start()
    await selector().getByText('Development').waitFor()
    await url().fill('{{BASE_URL}}/echo?t={{API_TOKEN}}&u={{USER_ID}}')
    await send()
    expect(await page.getByLabel('Response body').textContent()).toContain('env-secret-value&u=u-42')
  })

  it('stops substituting when no environment is selected', async () => {
    await selector().click()
    await page.getByRole('menuitemradio', { name: 'No environment' }).click()
    expect(await page.getByTestId('resolved-url').textContent()).toContain('Undefined: BASE_URL')
    expect(consoleErrors).toEqual([])
  })
})

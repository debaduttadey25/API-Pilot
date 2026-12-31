import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeApp, launch } from './app'

let app: ElectronApplication
let page: Page
let dir: string
const consoleErrors: string[] = []

async function start(): Promise<void> {
  app = await launch(join(dir, 'profile'))
  page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  await page.getByRole('button', { name: 'Workspace' }).waitFor()
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-e2e-'))
  await start()
})

afterAll(async () => {
  await closeApp(app)
  rmSync(dir, { recursive: true, force: true })
})

const url = () => page.getByLabel('Request URL')
const dialog = () => page.getByRole('dialog')
const item = (name: string) => page.getByRole('treeitem', { name, exact: true })
const row = (name: string) => item(name).getByRole('button', { name, exact: false }).first()
const unsaved = () => page.getByRole('img', { name: 'Unsaved changes' })

async function answer(name: string, button = 'OK'): Promise<void> {
  await dialog().getByLabel('Name', { exact: true }).fill(name)
  await dialog().getByRole('button', { name: button }).click()
  await dialog().waitFor({ state: 'detached' })
}

async function menu(target: string, action: string): Promise<void> {
  await item(target).getByRole('button', { name: `Actions for ${target}` }).first().click()
  await page.getByRole('menuitem', { name: action }).click()
}

describe('collections', () => {
  it('creates a collection and folder from the keyboard and menus', async () => {
    await page.keyboard.press('Control+Shift+N')
    await answer('Users API')
    await menu('Users API', 'New folder')
    await answer('admin')
    await item('admin').waitFor()
  })

  it('saves the editor with Ctrl+S, including credentials', async () => {
    await url().fill('http://localhost:9/users?page=1')
    await page.getByRole('tab', { name: /Authorization/ }).click()
    await page.getByRole('combobox', { name: 'Authorization type' }).click()
    await page.getByRole('option', { name: 'Bearer Token' }).click()
    await page.getByLabel('Token', { exact: true }).fill('very-secret-token')
    await unsaved().waitFor()

    await page.keyboard.press('Control+s')
    await dialog().getByLabel('Request name').fill('List users')
    await dialog().getByRole('combobox', { name: 'Destination' }).click()
    await page.getByRole('option', { name: 'Users API / admin' }).click()
    await dialog().getByRole('button', { name: 'Save' }).click()
    await item('List users').waitFor()
    await unsaved().waitFor({ state: 'detached' })

    await url().fill('http://localhost:9/users?page=2')
    await unsaved().waitFor()
    await page.getByRole('button', { name: 'Save request' }).click()
    await unsaved().waitFor({ state: 'detached' })
    await page.screenshot({ path: 'test-results/collections.png' })
  })

  it('asks before discarding unsaved changes', async () => {
    await url().fill('http://changed')
    await page.keyboard.press('Control+n')
    await dialog().getByText('Discard unsaved changes?').waitFor()
    await dialog().getByRole('button', { name: 'Cancel' }).click()
    expect(await url().inputValue()).toBe('http://changed')
    await page.keyboard.press('Control+n')
    await dialog().getByRole('button', { name: 'Discard' }).click()
    expect(await url().inputValue()).toBe('')
  })

  it('keeps everything across a restart, with no plain-text token on disk', async () => {
    await closeApp(app)
    const profile = join(dir, 'profile')
    const stored = readdirSync(profile)
      .filter((f) => f.startsWith('api-pilot.db'))
      .map((f) => readFileSync(join(profile, f), 'latin1'))
      .join('')
    expect(stored).toContain('List users')
    expect(stored).not.toContain('very-secret-token')

    await start()
    // Expanded folders are remembered, so the request is already visible.
    await row('List users').click()
    await expect.poll(() => url().inputValue()).toBe('http://localhost:9/users?page=2')
    await page.getByRole('tab', { name: /Authorization/ }).click()
    expect(await page.getByLabel('Token', { exact: true }).inputValue()).toBe('very-secret-token')
    expect(await unsaved().count()).toBe(0)
  })

  it('finds saved requests from search', async () => {
    await page.keyboard.press('Control+n')
    await page.keyboard.press('Control+k')
    await dialog().getByRole('combobox').fill('list us')
    await page.keyboard.press('Enter')
    await expect.poll(() => url().inputValue()).toContain('/users')
  })

  it('renames, moves and deletes', async () => {
    await menu('List users', 'Rename')
    await answer('All users')
    await page.getByRole('region', { name: 'Request' }).getByText('All users').waitFor()

    await menu('All users', 'Move')
    await dialog().getByRole('combobox', { name: 'Destination' }).click()
    await page.getByRole('option', { name: 'Users API', exact: true }).click()
    await dialog().getByRole('button', { name: 'Move' }).click()
    await item('admin').getByText('Empty').waitFor()

    await menu('Users API', 'Delete')
    await dialog().getByRole('button', { name: 'Delete' }).click()
    await item('Users API').waitFor({ state: 'detached' })
    // The text stays in the editor, now unsaved.
    expect(await url().inputValue()).toContain('/users')
    await unsaved().waitFor()
  })

  it('keeps workspaces separate', async () => {
    await page.keyboard.press('Control+Shift+N')
    await answer('Mine')
    await page.getByRole('button', { name: 'Workspace' }).click()
    await page.getByRole('menuitem', { name: 'New workspace' }).click()
    await answer('Client work')
    await page.getByRole('button', { name: 'Workspace' }).getByText('Client work').waitFor()
    await item('Mine').waitFor({ state: 'detached' })

    await page.getByRole('button', { name: 'Workspace' }).click()
    await page.getByRole('menuitemradio', { name: 'My Workspace' }).click()
    await item('Mine').waitFor()
    expect(consoleErrors).toEqual([])
  })

  it('asks before closing with unsaved changes', async () => {
    await url().fill('http://not-saved')
    await app.evaluate(({ dialog }) => {
      const state = globalThis as unknown as { asked: number }
      state.asked = 0
      dialog.showMessageBoxSync = () => {
        state.asked++
        return 0 // Keep editing.
      }
    })
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close())
    await expect
      .poll(() => app.evaluate(() => (globalThis as unknown as { asked: number }).asked))
      .toBe(1)
    expect(await url().inputValue()).toBe('http://not-saved')
  })
})

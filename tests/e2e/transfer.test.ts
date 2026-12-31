import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeApp, launch } from './app'

let app: ElectronApplication
let page: Page
let dir: string
const consoleErrors: string[] = []

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'api-pilot-e2e-'))
  app = await launch(join(dir, 'profile'))
  page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && consoleErrors.push(m.text()))
  await page.getByRole('button', { name: 'Import' }).waitFor()
  // The native file pickers are replaced; everything behind them is real.
  await app.evaluate(
    ({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [paths.open] })
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: paths.save })
    },
    { open: resolve('tests/fixtures.postman.json'), save: join(dir, 'out.json') }
  )
})
afterAll(async () => {
  await closeApp(app)
  rmSync(dir, { recursive: true, force: true })
})

const dialog = () => page.getByRole('dialog')
const url = () => page.getByLabel('Request URL')

describe('import and export', () => {
  it('imports a Postman collection and reports what was skipped', async () => {
    await page.getByRole('button', { name: 'Import' }).click()
    await dialog().getByRole('button', { name: /Choose Postman collection/ }).click()
    await dialog().getByText('Added 3 requests.').waitFor()
    await dialog().getByText(/HEAD is not supported/).waitFor()
    await dialog().getByRole('button', { name: 'OK' }).click()
    await page.getByRole('treeitem', { name: 'Shop API' }).waitFor()
  })

  it('exports it without credentials by default', async () => {
    await page.getByRole('button', { name: 'Actions for Shop API' }).click()
    await page.getByRole('menuitem', { name: 'Export' }).click()
    await page.screenshot({ path: 'test-results/export.png' })
    await dialog().getByRole('button', { name: 'Export' }).click()
    await expect
      .poll(() => {
        try {
          return readFileSync(join(dir, 'out.json'), 'utf8')
        } catch {
          return ''
        }
      })
      .toContain('"Get user"')
    expect(readFileSync(join(dir, 'out.json'), 'utf8')).not.toContain('lovelace')
  })

  it('imports a command pasted into the URL field', async () => {
    await app.evaluate(({ clipboard }) =>
      clipboard.writeText(`curl https://api.test/pasted -H 'X-A: 1' -u me:hunter2`)
    )
    await url().click()
    await page.keyboard.press('Control+v')
    await expect.poll(() => url().inputValue()).toBe('https://api.test/pasted')
  })

  it('copies the request as cURL, hiding the password unless asked', async () => {
    await page.getByRole('button', { name: 'Copy as cURL' }).click()
    const command = dialog().getByLabel('Generated command')
    expect(await command.inputValue()).toContain('me:^<redacted^>')
    await dialog().getByText('Include passwords, tokens and keys').click()
    expect(await command.inputValue()).toContain('me:hunter2')
    await page.screenshot({ path: 'test-results/curl.png' })
    await dialog().getByRole('button', { name: 'Copy' }).click()
    await dialog().getByRole('button', { name: 'Copied' }).waitFor()
    expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toContain('me:hunter2')
    await dialog().getByRole('button', { name: 'Close' }).first().click()
  })

  it('imports from the dialog, asking before it discards unsaved work', async () => {
    await page.getByRole('button', { name: 'Import' }).click()
    await dialog().getByLabel('cURL command').fill('curl -X DELETE https://api.test/items/9')
    await dialog().getByRole('button', { name: 'Import cURL' }).click()
    await dialog().getByRole('button', { name: /Discard/ }).click()
    await expect.poll(() => url().inputValue()).toBe('https://api.test/items/9')
    expect(await page.getByRole('combobox', { name: 'HTTP method' }).textContent()).toBe('DELETE')
    expect(consoleErrors).toEqual([])
  })
})

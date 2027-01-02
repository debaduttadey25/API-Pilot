import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeApp } from './app'
import { startServer, type TestServer } from '../unit/helpers'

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
})

afterAll(async () => {
  await closeApp(app)
  await server?.close()
  rmSync(dir, { recursive: true, force: true })
})

const url = () => page.getByLabel('Request URL')
const tab = (name: string | RegExp, pane = 'Request') =>
  page.getByRole('region', { name: pane }).getByRole('tab', { name })
const status = () => page.getByTestId('status')
const responseBody = () => page.getByLabel('Response body')

async function choose(label: string, option: string): Promise<void> {
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

async function writeCode(label: string, code: string): Promise<void> {
  const editor = page.getByLabel(label, { exact: true })
  await editor.click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(code)
}

describe('request builder', () => {
  it('keeps the URL and parameter table in step', async () => {
    await url().fill(`${server.url}/echo?a=1`)
    await tab(/Params/).click()
    expect(await page.getByLabel('parameter 1 value').inputValue()).toBe('1')
    await page.getByRole('button', { name: 'Add parameter' }).click()
    await page.getByLabel('parameter 2 key').fill('b')
    await page.getByLabel('parameter 2 value').fill('2')
    expect(await url().inputValue()).toBe(`${server.url}/echo?a=1&b=2`)
    await page.getByLabel('Enable parameter 1').click()
    expect(await url().inputValue()).toBe(`${server.url}/echo?b=2`)
  })

  it('sends with headers, auth, JSON body and scripts', async () => {
    await choose('HTTP method', 'POST')
    await tab(/Authorization/).click()
    await choose('Authorization type', 'Bearer Token')
    await page.getByLabel('Token', { exact: true }).fill('e2e-token')
    await tab(/Body/).click()
    await choose('Body type', 'JSON')
    await writeCode('Request body', '{"hello":"world"}')
    await tab(/Pre-request/).click()
    await writeCode('Pre-request script', "pm.request.headers.set('X-Script', 'ran'); console.log('before')")
    await tab('Tests').click()
    await writeCode(
      'Test script',
      "pm.test('ok', () => pm.expect(pm.response.code).to.equal(200))\npm.test('bad', () => pm.expect(1).to.equal(2))"
    )
    // From inside the editor, to prove it does not swallow the shortcut.
    await page.keyboard.press('Control+Enter')

    await status().waitFor()
    expect(await status().textContent()).toContain('200')
    const body = await responseBody().textContent()
    expect(body).toContain('Bearer e2e-token')
    expect(body).toContain('"x-script": "ran"')
    expect(body).toContain('hello')
    await page.screenshot({ path: 'test-results/response.png' })
    await tab(/Test results/, 'Response').click()
    await page.getByLabel('Passed').waitFor()
    await page.getByLabel('Failed').waitFor()
    await tab('Console', 'Response').click()
    await page.getByText('before', { exact: true }).waitFor()
  })

  it('uploads a file chosen through the native dialog', async () => {
    const file = join(dir, 'upload.txt')
    writeFileSync(file, 'uploaded-contents')
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] })
    }, file)
    await tab(/Body/).click()
    await choose('Body type', 'Multipart Form Data')
    await page.getByRole('button', { name: 'Add part' }).click()
    await page.getByLabel('part 1 key').fill('doc')
    await choose('part 1 type', 'File')
    await page.getByRole('button', { name: 'Choose file' }).click()
    await page.getByRole('button', { name: 'upload.txt' }).waitFor()
    await page.getByRole('button', { name: 'Send' }).click()
    await status().waitFor()
    // The console stays selected from the test above, because the tab is kept between sends.
    await tab('Pretty', 'Response').click()
    expect(await responseBody().textContent()).toContain('uploaded-contents')
  })

  it('cancels, times out and explains connection errors', async () => {
    await choose('Body type', 'None')
    await url().fill(`${server.url}/slow`)
    await url().press('Enter')
    await page.getByRole('button', { name: 'Cancel' }).click()
    await page.getByRole('alert').getByText('Request cancelled.').waitFor()

    await tab('Options').click()
    await page.getByLabel('Timeout (ms)').fill('200')
    await page.getByRole('button', { name: 'Send' }).click()
    await page.getByRole('alert').getByText(/No complete response within 200 ms/).waitFor()

    // Windows takes about two seconds to refuse, longer than the timeout above.
    await page.getByLabel('Timeout (ms)').fill('30000')
    await url().fill('http://127.0.0.1:1')
    await page.getByRole('button', { name: 'Send' }).click()
    await page.getByRole('alert').getByText(/Connection refused/).waitFor()
    await page.screenshot({ path: 'test-results/error.png' })
  })

  it('focuses the URL with Ctrl+L and logs no errors', async () => {
    await page.getByLabel('Timeout (ms)').click()
    await page.keyboard.press('Control+l')
    expect(await url().evaluate((el) => el === el.ownerDocument.activeElement)).toBe(true)
    expect(consoleErrors).toEqual([])
  })
})

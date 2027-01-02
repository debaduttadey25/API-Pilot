// Smoke test of the built app in release/win-unpacked, using a throwaway profile.
// Run after `npm run package`: npm run package:check
const { spawn } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { chromium } = require(path.resolve('node_modules/playwright-core'))

// Pass a path to check an installed copy instead of the build output.
const EXE = path.resolve(process.argv[2] ?? 'release/win-unpacked/API Pilot.exe')
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'api-pilot-pkg-'))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function start(env = {}) {
  const child = spawn(EXE, ['--remote-debugging-port=9444', `--user-data-dir=${profile}`], { env: { ...process.env, ...env } })
  for (let i = 0; i < 60; i++) {
    await sleep(500)
    try {
      const browser = await chromium.connectOverCDP('http://127.0.0.1:9444')
      const page = browser.contexts()[0].pages()[0]
      if (page) return { child, browser, page }
      await browser.close()
    } catch {}
  }
  child.kill()
  throw new Error('The packaged app did not start')
}
async function stop({ child, browser, page }) {
  const exited = new Promise((r) => child.once('exit', r))
  // Close like a user would, discarding the unsaved-changes prompt if there is none.
  await page.close({ runBeforeUnload: false }).catch(() => {})
  await Promise.race([exited, sleep(8000).then(() => child.kill())])
  await browser.close().catch(() => {})
}

;(async () => {
  const server = http.createServer((q, s) => s.end(JSON.stringify({ url: q.url, headers: q.headers })))
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const report = {}
  const errors = []

  let app = await start({ ELECTRON_RENDERER_URL: 'https://example.invalid' })
  let { page } = app
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.getByRole('button', { name: 'Environment', exact: true }).waitFor()
  report.loadedFrom = new URL(page.url()).protocol + '//' + new URL(page.url()).host
  await page.getByLabel('Request URL').fill(`${base}/packaged`)
  await page.getByRole('tab', { name: /Authorization/ }).click()
  await page.getByRole('combobox', { name: 'Authorization type' }).click()
  await page.getByRole('option', { name: 'Bearer Token' }).click()
  await page.getByLabel('Token', { exact: true }).fill('packaged-secret-token')
  const tabs = page.getByRole('region', { name: 'Request' })
  await tabs.getByRole('tab', { name: /Pre-request/ }).click()
  await page.getByRole('textbox', { name: 'Pre-request script' }).click()
  await page.keyboard.insertText("pm.request.headers.set('X-From-Script', 'sandboxed')")
  await tabs.getByRole('tab', { name: /Tests/ }).click()
  await page.getByRole('textbox', { name: 'Test script' }).click()
  await page.keyboard.insertText("pm.test('header arrived', () => pm.expect(pm.response.json().headers['x-from-script']).to.equal('sandboxed'))")
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByTestId('status').waitFor()
  report.status = await page.getByTestId('status').textContent()
  await sleep(500)
  report.scriptTest = await page.getByRole('tab', { name: /Test results/ }).textContent()
  fs.mkdirSync('test-results', { recursive: true })
  await page.screenshot({ path: 'test-results/packaged.png' })
  await stop(app)

  app = await start()
  page = app.page
  await page.getByRole('button', { name: 'Environment', exact: true }).waitFor()
  await page.keyboard.press('Control+h')
  await page.locator('aside li').first().locator('button').first().click()
  await page.getByLabel('Request URL').waitFor()
  await sleep(500)
  report.reopenedAfterRestart = (await page.getByLabel('Request URL').inputValue()) === `${base}/packaged`
  await stop(app)

  const stored = fs.readdirSync(profile).filter((f) => f.startsWith('api-pilot.db'))
    .map((f) => fs.readFileSync(path.join(profile, f), 'latin1')).join('')
  report.databaseCreated = stored.length > 0
  report.tokenInPlaintext = stored.includes('packaged-secret-token')
  report.consoleErrors = errors
  console.log(JSON.stringify(report))
  const passed = report.status.startsWith('200') && report.scriptTest.endsWith('1/1') && report.reopenedAfterRestart && report.databaseCreated && !report.tokenInPlaintext && errors.length === 0
  server.close()
  fs.rmSync(profile, { recursive: true, force: true })
  console.log(passed ? 'PASSED' : 'FAILED')
  process.exit(passed ? 0 : 1)
})().catch((e) => { console.log(e.message); process.exit(1) })

// Draws build/icon.png from the app's logo. Run with: npm run icon
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="104" fill="#3b82f6"/>
  <g transform="translate(96 96) scale(13.333)" fill="none" stroke="#fff" stroke-width="2"
     stroke-linecap="round" stroke-linejoin="round">
    <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/>
    <path d="m21.854 2.147-10.94 10.939"/>
  </g>
</svg>`

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false })
  await window.loadURL('data:text/html,<meta charset="utf-8">')
  // A canvas gives exact pixels and transparent corners, whatever the screen scaling.
  const url = await window.webContents.executeJavaScript(`new Promise((done, fail) => {
    const image = new Image()
    image.onload = () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 })
      canvas.getContext('2d').drawImage(image, 0, 0)
      done(canvas.toDataURL('image/png'))
    }
    image.onerror = fail
    image.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(SVG).toString('base64'))}
  })`)
  writeFileSync(join(__dirname, '../build/icon.png'), Buffer.from(url.split(',')[1], 'base64'))
  app.quit()
})

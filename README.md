# API Pilot

Desktop API testing application (Electron, React, TypeScript).

Requires Node 22.12 or newer.

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies and the Electron binary |
| `npm run dev` | Run with hot reload (F12 toggles DevTools) |
| `npm run typecheck` | Type-check all processes |
| `npm test` | Unit tests |
| `npm run build` | Type-check and build into `out/` |
| `npm start` | Run the built app |
| `npm run test:e2e` | Build, then test the real app |

See [docs/architecture.md](docs/architecture.md).

## Phases

- [x] 1. Project setup and Electron configuration
- [x] 2. Layout and navigation
- [x] 3. HTTP request builder
- [x] 4. Response viewer
- [x] 5. SQLite persistence and collections
- [x] 6. Environments and authorization
- [x] 7. History
- [x] 8. Import and export
- [x] 9. Testing, optimisation, security
- [x] 10. Windows installer

## Windows installer

```powershell
npm run package
```

```powershell
npm run package:check
```

The first writes `release/API-Pilot-Setup-<version>.exe` (x64, per-user, you choose the folder). The
second starts the built app with a throwaway profile and checks sending, the script sandbox,
restart and encryption. Close any running API Pilot first.

The installer is **not code signed**, so Windows SmartScreen warns on first run: choose *More info*,
then *Run anyway*. Uninstalling keeps your data in `%APPDATA%\API Pilot`. To redraw the icon, run
`npm run icon`.

## Shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+K | Search saved requests and commands |
| Ctrl+B | Show or hide the sidebar |
| Ctrl+H | Open history |
| Ctrl+T | New tab |
| Ctrl+W | Close tab |
| Ctrl+Tab / Ctrl+Shift+Tab | Next / previous tab |
| Ctrl+, | Settings |
| Ctrl+Enter | Send request |
| Ctrl+S | Save request |
| Ctrl+N | New request |
| Ctrl+Shift+N | New collection |
| Ctrl+L | Focus the URL |
| Ctrl+F | Search in the response (or in the editor you are typing in) |

## Tabs

Each request opens in its own tab, which keeps its edits, response and running call while you work
in another. A dot marks unsaved changes. Each workspace has its own tabs. Open tabs, unsaved edits and
responses are restored the next time the app starts, and are encrypted on disk. Closing a tab
discards them.

History holds one entry per method and URL. Sending the same one again moves it to the top.

## Variables

Write `{{NAME}}` in the URL, headers, authorization fields or body. **Global variables** apply
across a workspace; the selected **environment** overrides them. An undefined name in the URL
stops the request; elsewhere it is sent as written and reported above the response.

## History

Every request that goes out is listed per workspace, including ones that fail on the network.
Search it, filter by method, click an entry to open it, or run it again. Entries open as unsaved
copies, so saving one never overwrites a saved request. The newest 500 are kept; responses are not.

## Import and export

- **Postman collections** (v2.0 and v2.1): **Import** in the Collections sidebar. Folders, requests,
  authorization (including inherited), bodies and request scripts come across; collection variables
  become an environment. Skipped or unsupported parts are listed after the import.
- **Export:** a collection's menu saves Postman v2.1. Authorization fields and credential headers are
  left blank unless you tick the option. Environments are not exported.
- **cURL in:** paste a command into the URL field, or use **Import**.
- **cURL out:** the **Copy as cURL** button writes a command for Command Prompt or Bash (Git Bash, WSL). In
  PowerShell, run the Command Prompt version from `cmd`. Secret variables stay as `{{NAME}}` unless
  you include secrets.

Imports never read or attach files from your computer; choose form-data files again. Request
scripts are left out unless you tick the box in the Import dialog: a script can read your variables
and send them anywhere, so only include scripts from files you trust.

## Scripts

Pre-request and test scripts run in an isolated JavaScript engine with no access to Node,
files or the network. Each is stopped after 2 seconds. Async code is not supported.

```js
// Pre-request
pm.request.headers.set('X-Request-Time', Date.now())

// Tests
pm.test('status is 200', () => pm.expect(pm.response.code).to.equal(200))
pm.test('has an id', () => pm.expect(pm.response.json()).to.have.property('id'))
```

`pm.variables` (`get`, `has`, `set`) lasts for one send. `pm.environment` (`get`, `has`, `set`,
`unset`) is saved to the selected environment; new names that look like credentials are saved as
secrets.

A value that a script saves is used exactly as it is: `{{...}}` inside it is not expanded, so a
server cannot name one of your variables and have it sent back. Editing the value by hand turns
expansion on again.

`pm.request` has `method`, `url`, `body` and `headers` (`get`, `has`, `set`, `remove`).
`pm.response` has `code`, `status`, `responseTime`, `headers`, `text()` and `json()`.
This is a subset of Postman's API.

## Your data

Workspaces, collections, requests and variables are stored in SQLite at
`%APPDATA%\API Pilot\api-pilot.db`. To back it up, close the app and copy that file.

Bearer tokens, passwords, API key values and the `Authorization`, `Cookie`, `X-API-Key`,
`Api-Key` and `X-Auth-Token` headers are encrypted with your Windows account. They cannot be
read on another computer or account.

Variables marked **Secret** are encrypted the same way. Everything else is stored as plain text, **including secrets typed into the URL, parameters,
body or scripts**.

History stores each request as written, encrypted like a saved one, and shows the URL with secret
variables and URL passwords masked. A token typed directly into a URL is visible there.

## Current limits

- An unsaved request is not restored after a restart; the app asks before discarding it.
- Response bodies are cut off at 10 MB (download saves only that part); uploads are limited to 100 MB.
- Cookies are shown but not stored or sent back, and cookies set during a redirect are not listed.
- HTML preview is static: scripts, remote images and remote styles are blocked.
- Only JSON is re-formatted; HTML and XML are highlighted as received.
- The system proxy is not used.

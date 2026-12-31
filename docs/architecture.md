# API Pilot architecture

## Processes

| Layer | Folder | May use | Never |
| --- | --- | --- | --- |
| Renderer | `src/renderer` | React, Zustand, Tailwind | Node, network, database |
| Preload | `src/preload` | `contextBridge`, `ipcRenderer` | Exposing `ipcRenderer` itself |
| Main | `src/main` | Node, Electron | Trusting renderer input |
| Shared | `src/shared` | Plain types and constants | Node or DOM APIs |

Renderer flow: component → store → service → `window.apiPilot` → IPC → main.

## Decisions

| Decision | Reason |
| --- | --- |
| `electron-vite` | One Vite config and dev server for main, preload and renderer. |
| Renderer served from `app://api-pilot` | Gives a real origin and a CSP response header; avoids `file://` privileges. |
| Native title bar overlay | Keeps Windows 11 snap layouts and accessible window controls. |
| IPC returns `{ ok, data \| error }` | Errors are values the UI can show; internal messages do not cross the bridge. |
| `node:sqlite` in main (Phase 5) | Ships inside Electron, so no native module rebuild on Windows. |
| Node `http`/`https` for requests | Direct control of timing, cancellation and TLS settings. |
| QuickJS (WASM) in a worker thread for user scripts | `node:vm` is not a security boundary; the thread is killed at the deadline because QuickJS cannot interrupt its own built-ins. |

## Sending a request

`request.ipc` → `services/request.service` → pre-request script → `http/build` (URL, headers,
auth, body) → `http/send` (redirects, decompression, limits) → test script.

- Failures come back as data with a code and a readable message (`http/errors.ts`).
- One `AbortController` per request covers cancel and timeout, including time spent in scripts.
- Redirects to another origin drop `Authorization`, `Cookie` and header API keys.
- File uploads use tokens issued by the native dialog; the renderer never supplies a path.

## Response viewer

- The received bytes stay in main (only for the response on screen). Download refers to them by request
  ID, so the renderer never chooses a path or supplies file contents.
- Pretty view re-indents the JSON text without converting values, so large integer IDs are not rounded.
- HTML preview is an `iframe` with an empty `sandbox` that also inherits the app's CSP.

## Storage

- `database/` holds the connection and numbered migrations (`PRAGMA user_version`). Never edit a
  released migration; append one. History rows are pruned to 500 per workspace.
- Global variables are a hidden environment (`is_global`) per workspace.
- `services/library.service.ts` is the only code that reads or writes collections. It takes the
  encryption codec and file registry as arguments, so it is tested without Electron.
- Credentials are encrypted with `safeStorage` before they reach the database.
- Upload paths are stored in the database, but the renderer only receives fresh tokens.

In the renderer, `actions/library.actions.ts` holds the workflows (save, open, delete, unsaved
changes) so components stay thin.

## History

`request.service` records a row once a request is ready to go out: the draft as written (encrypted by
`services/drafts.ts`, shared with saved requests) plus the URL as sent with secrets masked. A failure
to record is logged on the response and never fails the request. The list never includes drafts.

## Import and export

`shared/curl.ts` and `shared/postman.ts` are pure converters. cURL is handled in the renderer; Postman
files are chosen, read and written by main (`services/transfer.service.ts`), so the renderer never
sees a path. An import is inserted in one transaction.

## Variables

`shared/variables.ts` defines precedence and `{{name}}` replacement for both processes. Main does the
real substitution (`http/substitute.ts`) after the pre-request script, so the renderer only previews,
with secrets masked. Headers that received a secret are dropped on cross-origin redirects.

## Untrusted input

- Imported scripts are opt-in. Script variable changes are validated and capped, and their values
  are `literal` (never expanded). Expansion has a size budget.
- Cross-origin redirects drop credential headers by name, plus any header carrying a secret value.
- History masks secret values wherever they appear in the URL.
- Error boundaries keep a rendering failure from blanking the window.

## Packaging

`electron-builder.yml` builds an NSIS installer. Only `out/`, `package.json` and the runtime
dependencies go into `app.asar`. Electron fuses switch off run-as-Node, `NODE_OPTIONS` and the
inspector flags, and load code only from the integrity-checked archive.

## Adding an IPC call

1. Add the channel and types in `src/shared/ipc.ts`.
2. Add the method to `src/preload/api.ts` and `src/preload/index.ts`.
3. Register a handler with `handle(channel, zodSchema, ...)` in `src/main/ipc`.
4. Call it from a renderer service.

## Renderer layout

- `lib/commands.ts` is the one command registry; the search palette and keyboard shortcuts both read it.
  Add an action there and it appears in both.
- `stores/ui.store.ts` holds layout state and persists it to `localStorage`. Application data goes to
  SQLite through main, not here.
- `components/ui` is generated by shadcn (`npx shadcn@latest add <name>`); class merging uses shadcn's `cn` package.

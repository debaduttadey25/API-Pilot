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
| Node `http`/`https` for requests (Phase 3) | Direct control of timing, cancellation and TLS settings. |
| QuickJS (WASM) for user scripts (Phase 3) | `node:vm` is not a security boundary. |

## Planned folders

Added when they have code: `main/http`, `main/scripting` (Phase 3), `main/database` (Phase 5),
`main/services` (Phase 6 onwards).

## Adding an IPC call

1. Add the channel and types in `src/shared/ipc.ts`.
2. Add the method to `src/preload/api.ts` and `src/preload/index.ts`.
3. Register a handler with `handle(channel, zodSchema, ...)` in `src/main/ipc`.
4. Call it from a renderer service.

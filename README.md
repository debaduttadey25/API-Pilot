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
- [ ] 2. Layout and navigation
- [ ] 3. HTTP request builder
- [ ] 4. Response viewer
- [ ] 5. SQLite persistence and collections
- [ ] 6. Environments and authorization
- [ ] 7. History
- [ ] 8. Import and export
- [ ] 9. Testing, optimisation, security
- [ ] 10. Windows installer

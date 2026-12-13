# ArbiterDesk Architecture

## 1. Scope and constraints

ArbiterDesk is a Windows-first Electron desktop application for running individual and team
chess tournaments completely offline. Step 1 establishes the runtime, security boundary,
database foundation, tooling and documentation. Step 2 adds the pure pairing engine. Step 3
adds the pure standings and tie-break engine. Tournament CRUD, the projector and packaging
arrive in later steps.

Non-negotiable constraints:

- No remote API calls, CDNs, remote fonts, telemetry, crash reporting or auto-updates.
- Every tournament is a local SQLite file that can be copied, backed up and reopened.
- No artificial limits on players, teams, rounds or boards per team.
- The renderer never receives Node.js, SQLite or arbitrary filesystem access.
- The chess engine will be deterministic and executable outside Electron.
- No tournament database is created at startup; a connection is opened on demand.

## 2. Process model

```text
┌──────────────────────── Renderer: Admin ────────────────────────┐
│ React 18 + Tailwind CSS + Lucide + local fonts                  │
│ Dashboard · roster · round manager · standings                  │
└───────────────────────────┬─────────────────────────────────────┘
                            │ narrow typed API
┌──────────────────────── Renderer: Projector ────────────────────┐
│ Planned for Step 6. Read-only, high-contrast, no editing.       │
└───────────────────────────┬─────────────────────────────────────┘
                            │ preload / contextBridge
┌──────────────────────── Electron Main ──────────────────────────┐
│ Window lifecycle · IPC validation · command queue                │
│ Tournament services · SQLite owner · snapshots · PDF/print       │
└───────────────┬──────────────────────────────┬──────────────────┘
                │                              │
       better-sqlite3                 Worker thread (planned Step 5)
       one .db per tournament         pure pairing/standings engine
```

The Main process is the only process allowed to touch SQLite or native modules. Renderer
windows call an explicit API exposed by `src/preload/index.ts`.

The future projector window will have a separate read-only preload and will not be
registered as a trusted sender for mutating IPC channels. The pairing and standings engines
will run in a worker thread and receive a plain, serialisable snapshot of the tournament state.

## 3. Current folder structure

```text
arbiter-desk/
├── docs/
│   ├── architecture.md
│   ├── database.md
│   ├── rules.md
│   └── testing.md
├── scripts/
│   ├── rebuild-native.mjs
│   ├── smoke-main.mjs
│   ├── smoke-worker.cjs
│   └── verify-native.cjs
├── src/
│   ├── core/
│   │   ├── pairing/
│   │   │   ├── availability.ts
│   │   │   ├── berger.ts
│   │   │   ├── colors.ts
│   │   │   ├── initialRanking.ts
│   │   │   ├── matching.ts
│   │   │   ├── swiss.ts
│   │   │   ├── teamBoards.ts
│   │   │   └── validation.ts
│   │   ├── standings/
│   │   │   ├── index.ts
│   │   │   ├── ledger.ts
│   │   │   ├── ranking.ts
│   │   │   ├── scoring.ts
│   │   │   ├── standings.ts
│   │   │   ├── tiebreaks.ts
│   │   │   ├── types.ts
│   │   │   └── validation.ts
│   │   ├── utils/
│   │   │   ├── compare.ts
│   │   │   └── random.ts
│   │   ├── index.ts
│   │   └── types.ts
│   ├── main/
│   │   ├── db/
│   │   │   └── connection.ts
│   │   ├── ipc/
│   │   │   └── router.ts
│   │   ├── security/
│   │   │   ├── hardenSession.ts
│   │   │   ├── networkPolicy.ts
│   │   │   └── trustedSenders.ts
│   │   ├── windows/
│   │   │   └── mainWindow.ts
│   │   └── index.ts
│   ├── preload/
│   │   └── index.ts
│   ├── renderer/
│   │   ├── index.html
│   │   └── src/
│   │       ├── App.tsx
│   │       ├── env.d.ts
│   │       ├── main.tsx
│   │       └── styles.css
│   └── shared/
│       ├── ipc.ts
│       └── points.ts
├── tests/
│   ├── helpers/
│   │   ├── pairing.ts
│   │   └── standings.ts
│   ├── property/
│   │   ├── pairing.property.test.ts
│   │   └── standings.property.test.ts
│   └── unit/
│       ├── availability.test.ts
│       ├── berger.test.ts
│       ├── colors.test.ts
│       ├── initialRanking.test.ts
│       ├── matching.test.ts
│       ├── networkPolicy.test.ts
│       ├── points.test.ts
│       ├── standings.ranking.test.ts
│       ├── standings.scoring.test.ts
│       ├── standings.tiebreaks.test.ts
│       ├── standings.validation.test.ts
│       ├── swiss.test.ts
│       └── teamBoards.test.ts
├── AGENTS.md
├── electron.vite.config.ts
├── vitest.config.ts
└── package.json
```

Planned growth, by step:

- `src/main/services`: tournament, roster, round, backup, import/export and print services.
- `src/main/db/migrations`: embedded TypeScript migrations.
- `src/main/workers`: pairing/standings worker consuming the pure engine.
- `src/renderer/src/features`: dashboard, players, teams, rounds, standings, projector, print.
- `src/renderer/projector.html`: second-window entry point.

The Step 2 pairing engine and Step 3 standings engine are deliberately framework-free.
`matching.ts` is the only module that imports `edmonds-blossom`; all other engine modules
operate on plain data. This keeps the engines portable to a future worker thread and testable
under Node/Vitest.

## 4. Security baseline

`BrowserWindow` settings:

- `contextIsolation: true`
- `nodeIntegration: false`
- `sandbox: true`
- `webSecurity: true`
- `allowRunningInsecureContent: false`
- `devTools: false` in packaged builds
- preload loaded from the bundled preload entry point

Additional controls:

- `setWindowOpenHandler` always denies new windows.
- `will-navigate` is cancelled for every navigation.
- `will-attach-webview` is cancelled.
- Permission requests and permission checks are denied.
- Downloads are cancelled.
- HTTP, HTTPS, WebSocket and secure WebSocket requests are filtered at session level.
  Production denies all of them; development allows only the exact Vite host.
- The only preload API currently exposed is `window.arbiterDesk.getHealth()`.
- IPC handlers validate the sender against a registry of trusted `webContents` IDs.
- The production CSP forbids network connections, objects, frames and forms.
- The development CSP allows inline scripts and localhost connections because Vite HMR
  requires them; this relaxation never applies to a packaged build.

Content Security Policy is injected by a small Vite plugin in
`electron.vite.config.ts`, replacing the `__CSP__` placeholder during HTML transformation.

## 5. Startup lifecycle

1. Request a single-instance lock.
2. Register global `web-contents-created` guards.
3. On `app.whenReady`, harden the default session.
4. Register the IPC router.
5. Create the main window with secure `webPreferences`.
6. Register the window's `webContents` as trusted for IPC.
7. On `will-quit`, close any open SQLite connection.

No database connection is opened at startup. `DatabaseManager.status` reports `closed`
until a tournament file is opened in a later step.

## 6. Data ownership

- Main process: exclusive owner of `better-sqlite3`.
- Renderer: view models and commands only, through preload.
- Shared module: pure types, channel names and half-point arithmetic.
- Core engine: pure pairing and standings computation, no I/O, no Electron and no SQLite.
- Future worker: executes the same pure engines off the Main thread.

All scores are represented as integer half-points (`_x2`), never accumulated as floating
point values. Individual SB and team EMGSB use exact integer quarter-points (`_x4`) because
two half-point factors can produce a quarter point. See `docs/database.md`.

## 6.1 Pairing engine

The Step 2 engine is a pure library in `src/core`:

- `pairRound(input)` validates a plain snapshot, computes availability, assigns a
  pairing-allocated bye when needed, and returns either a complete pairing result or a
  structured error.
- Round 1 uses the explicit TPN S1/S2 split. Later rounds build score groups, S1/S2 labels and
  a weighted general graph; rematches are removed and weighted Blossom solves the matching.
- `matching.ts` is the only module that imports `edmonds-blossom`. The wrapper checks maximum
  cardinality, symmetry, legal edges and cost safety.
- Berger schedules and team-board helpers are independent of the Swiss matcher.
- The engine has no Electron, SQLite, filesystem, clock or random global dependencies. A saved
  seed is the only randomness input.

A future worker can call the same `pairRound` function with a serialisable snapshot; no engine
module needs to move or be rewritten.

## 6.2 Standings engine

The Step 3 engine is a pure library in `src/core/standings`:

- `calculateStandings(input, throughRound?)` validates a plain tournament snapshot, rebuilds
  the encounter ledger and primary scores, derives opponent-dependent values, applies the
  configured tie-break order and returns rows, a ranking trace and warnings.
- `scoring.ts` owns game/match scale conversion and the fixed bye/forfeit awards.
- `ledger.ts` records one encounter per participant per match, including virtual opponents,
  board counts, over-the-board wins, Black wins and pending state.
- `tiebreaks.ts` implements BH-C1, BH, SB, GP, DE, WIN and BWG with exact integer units.
- `ranking.ts` applies criteria only to groups still tied and assigns competition ranks.
- The engine has no Electron, SQLite, filesystem, clock or random global dependencies. It
  never reads a previous result from a cache, so retroactive corrections always cascade.

The future worker can call `pairRound` and `calculateStandings` with the same serialisable
snapshots used by the Main process.

## 7. Offline verification

The application must remain functional with no network adapter. The current controls are:

- no remote URLs in HTML, CSS or TypeScript;
- fonts bundled through `@fontsource`;
- icons bundled through `lucide-react`;
- production CSP `connect-src 'none'`;
- Electron session request filter denying remote HTTP(S)/WebSocket traffic.

The smoke test opens a SQLite database in the operating-system temporary directory and
removes it afterwards. It must never create database files inside the repository.

`npm run rebuild` attempts a source rebuild for Electron and, when the C++ toolchain is not
available, verifies the ABI-stable Node-API prebuild shipped with `better-sqlite3` 13. The
verification runs the native module inside the Electron binary. `npm run rebuild:source`
forces a source rebuild for machines with Visual Studio/Build Tools.

# ArbiterDesk Architecture

## 1. Scope and constraints

ArbiterDesk is a Windows-first Electron desktop application for running individual and team
chess tournaments completely offline. Step 1 establishes the runtime, security boundary,
database foundation, tooling and documentation. Step 2 adds the pure pairing engine. Step 3
adds the pure standings and tie-break engine. Step 4 adds SQLite migrations, Main services,
secure IPC and the administrative dashboard for tournaments, teams, rosters, imports,
backups and portability. Step 5 adds the round manager: worker Swiss generation, editable
drafts, warnings, team lineups, results, completion/reopening, stale detection and standings.
Step 6 adds the synchronized read-only projector window and native A4 PDF documents through a
hidden print window and `webContents.printToPDF()`. Step 7 adds electron-builder packaging for
Windows x64 (NSIS per-user installer and portable executable), unpacked native/worker paths,
the Windows CI workflow and the offline packaged smoke test.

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
│ projector.html · read-only bridge · high-contrast · virtualised │
│ pairings/standings · optional auto-scroll · no edit controls    │
└───────────────────────────┬─────────────────────────────────────┘
                            │ preload / contextBridge
┌──────────────────────── Electron Main ──────────────────────────┐
│ Window lifecycle · IPC validation · command queue                │
│ Tournament services · SQLite owner · snapshots · PDF/print       │
│ PROJECTOR/PRINT roles · hidden print.html · printToPDF           │
└───────────────┬──────────────────────────────┬──────────────────┘
                │                              │
       better-sqlite3                 Worker thread
       one .db per tournament         pure Swiss pairing engine
```

The Main process is the only process allowed to touch SQLite or native modules. Renderer
windows call an explicit API exposed by `src/preload/index.ts`. Step 4 implements the
single-writer session, repositories, audit log, native dialogs, snapshots and the admin UI.
Step 5 adds the round manager and the worker-backed Swiss generation.

The projector window has a separate read-only preload (`out/preload/projector.js`), is
registered as `PROJECTOR` and is rejected by Main for every mutating or admin channel. The
hidden print window uses a `PRINT` role and can only read its one immutable job document and
signal font/layout readiness. Swiss pairing runs in a worker thread and receives a plain,
serialisable snapshot of the tournament state; in packaged builds the worker and shared chunk
are loaded from `resources/app.asar.unpacked/out/main`. Standings are pure and fast enough to
recompute in Main on demand; the round manager, projector and print builders call the same
engine.

Packaged build layout (electron-builder, asar enabled):

```text
ArbiterDesk.exe
resources/
  app.asar                 out/main/index.js, out/preload/*, out/renderer/*, JS deps
  app.asar.unpacked/
    node_modules/better-sqlite3/**   explicit Node-API prebuild loaded by Main
    node_modules/edmonds-blossom/**  dependency of the unpacked Swiss worker
    out/main/workers/pairingWorker.js
    out/main/chunks/swiss-*.js
```

`connection.ts` resolves `better-sqlite3/prebuilds/<platform>-<arch>.node` from
`resources/app.asar.unpacked` and passes it to `new Database(path, { nativeBinding })`.
`pairingRunner.ts` rewrites an `app.asar` worker path to the sibling `app.asar.unpacked` copy.
`app:health` reports `packaged`, `nativeModulePath` and `pairingWorkerPath` so the packaged
smoke can assert the exact unpacked files in use. Migrations are embedded in the Main bundle;
no runtime path points into the asar archive for migrations or database data.

## 3. Current folder structure

```text
arbiter-desk/
├── .github/workflows/ci.yml
├── docs/
│   ├── architecture.md
│   ├── database.md
│   ├── ipc.md
│   ├── rules.md
│   ├── testing.md
│   └── screenshots/
│       ├── admin-rounds.png
│       └── projector-pairings.png
├── examples/demo-tournament.json
├── resources/
│   ├── icon.ico
│   └── icon.png
├── scripts/
│   ├── rebuild-native.mjs
│   ├── smoke-main.mjs
│   ├── smoke-worker.cjs
│   ├── smoke-step6.mjs
│   ├── step6-print-harness.ts
│   ├── step6-seed.ts
│   ├── smoke-packaged.mjs
│   └── verify-native.cjs
├── src/
│   ├── core/
│   │   ├── pairing/        ranking, availability, colours, matching, Swiss, Berger, team boards
│   │   ├── standings/      scoring, encounter ledger, tie-breaks, ranking
│   │   ├── rounds/         round history, cached scoring, draft validation, warning analysis
│   │   ├── print/          filters, roster, pairings, score sheets, standings, crosstable, naming
│   │   ├── utils/          deterministic compare, seeded PRNG, canonical JSON/hash
│   │   ├── index.ts
│   │   └── types.ts
│   ├── main/
│   │   ├── db/             connection (native binding resolution), migrations, mappers, repositories
│   │   ├── ipc/            router, DTO validation, post-commit broadcast
│   │   ├── security/       network policy, session hardening, sender roles
│   │   ├── services/       session/queue, tournament, player, team, preferences, dialogs,
│   │   │                   import, backup/restore, JSON portability, round manager, pairing
│   │   │                   runner, projectorService, printService, printData
│   │   ├── windows/        mainWindow, projectorWindow, printWindow, loadRendererPage
│   │   ├── workers/        pairingWorker.ts
│   │   └── index.ts
│   ├── preload/
│   │   ├── index.ts        ADMIN bridge window.arbiterDesk
│   │   ├── projector.ts    read-only window.arbiterProjector
│   │   └── print.ts        narrow window.arbiterPrint
│   ├── renderer/
│   │   ├── index.html
│   │   ├── projector.html
│   │   ├── print.html
│   │   └── src/
│   │       ├── App.tsx
│   │       ├── components/ TournamentForm.tsx, ui.tsx
│   │       ├── features/   HomeDashboard.tsx, workspace/ (round manager, standings, players,
│   │       │               teams, import, backups, settings, ProjectorModal, PrintModal,
│   │       │               FilterControls, Workspace)
│   │       ├── print/      PrintApp.tsx, main.tsx, print.css
│   │       ├── projector/  ProjectorApp.tsx, main.tsx, projector.css
│   │       ├── lib/format.ts
│   │       ├── env.d.ts
│   │       ├── main.tsx
│   │       └── styles.css
│   └── shared/             domain.ts, ipc.ts, points.ts, print.ts, projector.ts
├── tests/
│   ├── helpers/            database.ts, pairing.ts, standings.ts
│   ├── integration/        migrations, services, import, backup/portability, rounds,
│   │                       projector/print, IPC role guard, example tournament
│   ├── property/           fast-check pairing and standings invariants
│   └── unit/               pure engines, print builders, projector sync, DTOs, packaging paths
├── AGENTS.md
├── LICENSE
├── README.md
├── electron-builder.yml
├── electron.vite.config.ts
├── package.json
├── package-lock.json
├── tsconfig.json / tsconfig.node.json / tsconfig.web.json
└── vitest.config.ts
```

The Step 2 pairing engine, Step 3 standings engine and Step 5 round helpers are deliberately
framework-free. `matching.ts` is the only module that imports `edmonds-blossom`; all other
engine modules operate on plain data. This keeps the engines portable to the worker and testable
under Node/Vitest.

The Step 4 persistence layer is Main-only. `TournamentSession` serialises all operations
through one command queue; repositories use prepared statements; the renderer receives only
plain serialisable snapshots. The Step 5 round manager builds a pure history snapshot, runs the
Swiss engine in a worker and commits only against the revision captured before the worker
started.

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
- The admin preload exposes health, preferences, tournament, player, team, round, import,
  backup, portability, admin projector controls and PDF export methods. It exposes no raw
  `ipcRenderer`, path or filesystem primitive.
- The projector preload exposes only `getSnapshot`, `onTournamentUpdated` and
  `onProjectorUpdated`. The print preload exposes only `getDocument` and `markReady`. Both
  are self-contained files without shared preload chunks.
- IPC handlers validate the sender against a registry of trusted `webContents` IDs and roles.
  Mutating channels require an `ADMIN` window. `PROJECTOR` is read-only; `PRINT` can access
  only its print job channels.
- All file paths used by services come from native dialogs in Main, never from the renderer.
- The production CSP forbids network connections, objects, frames and forms.
- The development CSP allows inline scripts and localhost connections because Vite HMR
  requires them; this relaxation never applies to a packaged build.

Content Security Policy is injected by a small Vite plugin in
`electron.vite.config.ts`, replacing the `__CSP__` placeholder during HTML transformation.

## 5. Startup lifecycle

1. Request a single-instance lock.
2. Register global `web-contents-created` guards.
3. On `app.whenReady`, harden the default session.
4. Register the IPC router, which constructs preferences, dialogs, the tournament session and
   the domain services.
5. Create the main window with secure `webPreferences`.
6. Register the window's `webContents` as trusted `ADMIN`.
7. On `will-quit`, close any open SQLite connection.

No database connection is opened at startup. `DatabaseManager.status` reports `closed` until
the user creates or opens a tournament. Preferences live in `userData`; tournament data lives
only in the selected `.db` file.

## 6. Data ownership

- Main process: exclusive owner of `better-sqlite3`.
- Renderer: view models and commands only, through preload.
- Shared module: pure types, channel names and half-point arithmetic.
- Core engine: pure pairing, standings and round computation, no I/O, no Electron and no SQLite.
- Worker: executes the same pure Swiss pairing engine off the Main thread.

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

A worker can call the same `pairRound` function with a serialisable snapshot; no engine
module needs to move or be rewritten. `src/main/workers/pairingWorker.ts` is the built worker
entry point and `WorkerPairingRunner` adds a missing-file fallback and a timeout.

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

The worker calls `pairRound` with the same serialisable snapshots used by the Main process.
Standings are recomputed in Main from source rows; they are fast, pure and deterministic.

## 6.3 Round manager

The Step 5 flow is implemented in `src/main/services/roundService.ts` on top of the pure
`src/core/rounds` helpers:

- `history.ts` rebuilds scores, colour history, opponents, float direction, bye/forfeit flags
  and entry rounds from source matches. A late entrant is derived from the participant creation
  timestamp and the already generated rounds.
- `score.ts` recomputes cached match/board totals with the same scoring helpers as the
  standings engine, including explicit zero points for late-entry byes.
- `draft.ts` validates structural draft corruption only; rematches and colour problems remain
  warnings.
- `analysis.ts` produces the non-blocking warning set persisted in `pairing_warnings`.
- `canonical.ts` provides deterministic JSON and a 64-bit FNV-1a hash for `rounds.input_hash`.

Generation sequence: rebuild history, hash the input, create a verified snapshot, run the
worker, then commit in a transaction guarded by the revision captured before the worker. A
change during the worker returns `STALE_REVISION` and writes nothing. Regeneration of a
published round requires destructive confirmation. Retroactive corrections use
`TournamentSession.snapshotAndMutate`.

The admin renderer gains two tabs:

- **Turni**: round sidebar with statuses/stale flags, draft table with drag swaps and colour
  inversion, warnings with acknowledgement, team lineup editor, keyboard result entry, match
  forfeit, publish/complete/reopen and an inline standings table.
- **Classifica**: the full standings view through the last published/completed round.

### Draft pairing editor flow (CRUD audit)

For a `DRAFT` round in an `ACTIVE` tournament the Round Manager exposes **Modifica
abbinamenti**. `PairingEditorModal` initializes its local rows from `draftRowsFromMatches`
(table number, bye type, white and black entity ids), keeps every row and lets the arbiter
change both sides of normal matches or the single participant of a bye. The pure
`draftPairings.ts` helper normalizes rows (sort by table, keep table number and bye type, keep
bye rows single-sided), filters options through `eligibleDraftParticipants` (`TPN · name`
labels, no UUIDs; requested byes use paused participants required by the backend) and
validates locally on submit: missing selection, missing bye participant, self-pairing and
duplicates across matches/byes. Rematches and colour issues are not checked locally.

On submit the modal sends all returned `pairings` to the existing `rounds.savePairings` IPC
channel through `saveEditedPairings` in `RoundManagerPanel`. The parent wrapper reuses the
existing single-writer/revision-guard/audit flow, refreshes the snapshot and reloads the
round on success, and keeps the modal open with local edits on failure while showing the
Italian error. Backend `validateDraftPairings` remains authoritative and the resulting
warnings/standings become visible after the reload. Drag-and-drop table swaps and colour
inversion continue to use the same channel and are untouched.

## 6.4 Projector window (Step 6)

The projector is a separate `BrowserWindow` loading `projector.html` with the read-only
`window.arbiterProjector` bridge. It is trusted as `PROJECTOR`; every admin channel and every
mutation is rejected by Main with `FORBIDDEN`. `ProjectorService` owns:

- the persisted `userData/projector.json` state (view, selected round, filter, theme,
  auto-scroll flag/speed, display id, bounds and fullscreen);
- display selection (prefers a connected secondary display by default), F11/Escape
  full-screen handling and bounds capture;
- `projector:getSnapshot`, built from one consistent tournament read, supporting full or
  scope-limited reloads (`TOURNAMENT`, `PAIRINGS`, `STANDINGS`).

On open/reload the projector requests a full snapshot; on `visibilitychange` it resyncs.
Committed `tournament:updated` events are compared by `tournamentId`/`revision` and mapped to
the minimum changed scopes (`ROUNDS` → all data scopes, player/team changes → pairings and
standings, status → tournament, backup/export → none, restore/close → full). The renderer
virtualises long pairing and standings lists, keys rows stably, resets scroll only on
selection change and implements optional requestAnimationFrame auto-scroll with interaction
pause and `prefers-reduced-motion` support. Dark and light high-contrast themes use the
bundled local fonts and tabular numerals; there are no editing controls.

## 6.5 Native print/PDF (Step 6)

`PrintService` builds immutable paginated documents from one `TournamentSession.read()` via
the pure builders in `src/core/print`. The model covers roster, round pairings, blank
cut-out score sheets, final standings with quick filters and a landscape crosstable
(individual/teams, double rounds, colours and rounds, paginated by column and row blocks).
Pagination is computed in pure code so every A4 `.print-page` repeats the document header
and footer, controls page breaks and avoids a single unreadable table.

`src/renderer/print.html` is loaded in a hidden `PRINT`-role window with a dedicated preload.
The renderer receives only its immutable `PrintDocument`, waits for `document.fonts.ready`
and two animation frames, measures A4 page overflow and calls `print:ready`. Main rejects
overflow with `PRINT_LAYOUT_OVERFLOW`, otherwise calls `webContents.printToPDF` with
`printBackground`, CSS `@page` A4 size and margins, landscape selection for the crosstable,
tagged PDF and outline generation. The PDF is written to a temporary file and atomically
renamed into the destination chosen through the native save dialog.

## 6.6 Persistence, IPC and administrative UI

- `src/main/db/migrate.ts` applies embedded migrations and verifies `schema_migrations`,
  `PRAGMA user_version` and the presence of every v1 table.
- `TournamentSession` owns one connection, a `CommandQueue`, revision increments, audit rows
  and the mandatory snapshot hook.
- Repositories use prepared statements only. The renderer receives no SQL or raw IPC handle.
- `src/main/ipc/router.ts` validates DTOs, checks sender role, opens native dialogs and maps
  domain errors to `IpcResponse`.
- `src/main/ipc/broadcast.ts` sends `tournament:updated` only after a committed mutation.
- The renderer in `src/renderer/src/features` is a read model: dashboard, recent files,
  tournament form, players/teams CRUD, drag reorder, import wizard, backups, portability,
  round manager, standings and the read-only **Attività** activity log.
- `AuditPanel` reads `audit:list` pages (50 entries) through the typed preload bridge. It shows
  date/time, revision, an Italian action label and an entity label resolved from the current
  tournament snapshot (players and teams by opaque id; rounds/matches/games from safe payload
  fields). UUIDs, raw action codes and the parsed payload appear only inside a technical
  `<details>` element. Previous/next pagination exposes `from–to of total`; loading, empty and
  error states follow the other panels. The panel has no edit, delete or re-run controls.
- `BackupsPanel` (`Copie di sicurezza`) creates and restores verified backups through the typed
  bridge and exposes **Elimina** for a single listed app backup after an Italian confirmation;
  after deletion it reloads the list while the active database/revision stay untouched.
  `HomeDashboard` exposes **Rimuovi dai recenti** for each recent entry (including missing
  files), which calls `preferences:removeRecent` and refreshes the list without touching the
  `.db` file. The same shell includes no technology metadata in the normal view; technical
  diagnostics live behind **Info tecniche** / **Info turno** modals and `<details>` blocks.
- `preferences.json` in `userData` stores recents and last directories. Tournament data stays
  in the individual SQLite file. In packaged builds `userData` is
  `%APPDATA%\ArbiterDesk`, writable without administrator rights.
- `projector.json` in `userData` stores projector bounds, selected display/fullscreen, view,
  selected round, standings quick filter, theme and auto-scroll preferences. It is display
  state only and never part of a tournament database; no schema migration is needed.

## 7. Offline verification

The application must remain functional with no network adapter. The current controls are:

- no remote URLs in HTML, CSS or TypeScript;
- fonts bundled through `@fontsource`;
- icons bundled through `lucide-react`;
- production CSP `connect-src 'none'`;
- Electron session request filter denying remote HTTP(S)/WebSocket traffic.

The smoke tests open SQLite databases in the operating-system temporary directory and remove
them afterwards; they never create database files inside the repository.
`npm run smoke:rounds` runs the complete generate/publish/results/repair/team flow on temporary
databases. `npm run smoke:step6` builds a temporary Electron harness, generates every PDF kind
for individual and team tournaments in the temp directory, verifies `%PDF-`, page counts, A4
MediaBox orientation, embedded fonts and text operators, then launches the real app to check
projector synchronisation, mutation isolation, close/reopen snapshot recovery and persisted
preferences. Temporary PDFs are removed and never enter the repository.

`npm run smoke:packaged` runs against the actual electron-builder output
(`release/win-unpacked/ArbiterDesk.exe`) with `--user-data-dir` pointing to a temp directory,
`--host-resolver-rules=MAP * ~NOTFOUND` and dead HTTP(S) proxy variables to simulate an offline
host. It asserts `app:health` reports `packaged: true`, the native binding and worker paths
are inside `resources/app.asar.unpacked` and exist, and that running logs contain no
`ERR_FILE_NOT_FOUND`, no ABI mismatch and no remote HTTP(S) request. Using the real preload
bridge and native Win32-activated Save/Open dialogs (clipboard/SendKeys), it drives a fictional individual Swiss
tournament (create, player insert, CSV import, rounds 1–2, results, completion, tie-breaks),
a team tournament with `B = 6` and reserves (lineup, reserve on board 6, full colour inversion,
completed round and standings) and then verifies projector loading/read-only exposure,
all five individual PDF kinds plus a team PDF, JSON export, manual backup/restore, reopening
and correcting a historical result, and restart persistence of both tournaments, preferences
and `projector.json`. All smoke files, databases, PDFs and temporary userData are removed
afterwards; the release directory is never written to by the test.

`npm run rebuild` attempts a source rebuild for Electron and, when the C++ toolchain is not
available, verifies the ABI-stable Node-API prebuild shipped with `better-sqlite3` 13. The
verification runs the native module inside the Electron binary. `npm run rebuild:source`
forces a source rebuild for machines with Visual Studio/Build Tools. `npm run dist` runs
`npm run rebuild`, `npm run build` and `electron-builder --win --publish never`, so packaging
never leaves an unverified Node-only native build when Electron starts.

## 8. Packaging and release (Step 7)

`electron-builder.yml` defines the Windows x64 release configuration:

- `appId: com.arbiterdesk.app`, `productName: ArbiterDesk`, local icons in `resources/icon.ico`,
  per-user NSIS installer (`oneClick: false`, `perMachine: false`, changeable install directory,
  desktop/start-menu shortcuts, `deleteAppDataOnUninstall: false`) and portable executable.
- Artifacts use readable names: `release/ArbiterDesk-Setup-0.1.0-x64.exe` and
  `release/ArbiterDesk-Portable-0.1.0-x64.exe`. `publish: null` and `--publish never` keep
  release uploads and auto-updaters out of the project; builds are unsigned.
- `files` includes `out/**/*` and `package.json` only for app code; production dependencies
  are collected by electron-builder. `asarUnpack` keeps `node_modules/better-sqlite3/**`, all
  `*.node`, `node_modules/edmonds-blossom/**`, `out/main/workers/**` and
  `out/main/chunks/**` outside the archive. `npmRebuild: false` avoids electron-builder
  rebuilding native modules after our own `npm run rebuild` verification.
- Preload entries (`index`, `projector`, `print`) are self-contained files; projector and print
  HTML/CSS/JS and bundled local fonts are included in `out/renderer`. Production CSP remains
  `connect-src 'none'` on all three pages.
- User-writable state is outside installation/asar: tournament `.db` files and `backups/` are
  chosen/created by the user; `preferences.json` and `projector.json` live in
  `%APPDATA%\ArbiterDesk` (Electron `userData`). No database or preference is ever created in
  the install directory.
- `release/`, `dist/`, `out/`, `*.db`, `*.db-wal`, `*.db-shm`, `*.sqlite*` and `backups/` are
  ignored; installers, build output and test databases are never committed.
- `.github/workflows/ci.yml` runs on `windows-latest`: `npm ci`, typecheck, full tests, build
  and `smoke:main`; a packaging job runs `npm run dist` and uploads the installer/portable as
  workflow artifacts with `contents: read` permissions and no secrets/release publication.

Packaged layout and native path resolution are documented in section 2. The packaged offline
smoke (`scripts/smoke-packaged.mjs`) covers the executable, native module unpacking, pairing
worker, projector/PDF pages and persistence; native installer clicks, code signing and physical
multi-monitor placement remain manual desktop checks.

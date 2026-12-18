# ArbiterDesk

[![CI](https://github.com/grilloandrea/arbiter-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/grilloandrea/arbiter-desk/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-emerald.svg)](LICENSE)

**Offline-first Windows desktop application for individual and team chess tournaments.**
ArbiterDesk runs entirely from the local machine — no accounts, no cloud, no remote fonts,
no telemetry and no automatic updates. Each tournament is a single portable SQLite file; the
projector is a separate read-only window and the native A4 PDF documents are generated locally.

| Admin workspace — rounds and results | Read-only projector — pairings |
|---|---|
| ![Admin workspace with round pairings and standings](docs/screenshots/admin-rounds.png) | ![Read-only projector showing round pairings](docs/screenshots/projector-pairings.png) |

*Screenshots use the fictional tournament in [`examples/demo-tournament.json`](examples/demo-tournament.json).*

## Why ArbiterDesk

Tournament halls often have unreliable or no Internet access. ArbiterDesk is built for that
environment: install it once, import the entry list from CSV/XLSX (or JSON), run the rounds,
project pairings and standings on a second screen and print the documents — all without a
single network request.

## Features

### Individual and team tournaments

- Deterministic initial ranking: FIDE→FSI, FSI→FIDE, FIDE-first, manual order and seeded random.
- Swiss pairing with score groups, S1/S2 labels, floater costs and weighted Blossom matching.
- Hard no-rematch rule and colour constraints (`|colorDiff| <= 2`, no three colours in a row).
- Pairing-allocated byes, requested byes, late entrants, paused rounds and withdrawals.
- Berger round robin, single and double cycle, arbitrary field size, odd-field dummy bye.
- Team tournaments with **unlimited boards per team** (`B >= 1`), reserves on larger rosters,
  board-order enforcement or free order, vacancy forfeits and whole-match forfeits.
- Home/away board-colour parity and full team/individual match colour inversion.
- Live and final standings with BH-C1, BH, SB/EMGSB, GP, DE, WIN and BWG.
- Exact integer arithmetic: half-points `_x2`, quarter-points `_x4` for SB/EMGSB, no floating
  accumulation. Virtual opponents for byes/forfeits and full recalculation after corrections.
- Keyboard result entry (`1`, `2`/`=`, `0`, `F`), focus advance, editable drafts, persistent
  warnings with acknowledgement and stale-pairing detection via canonical input hashes.
- Full draft pairing editor: edit both sides of every match or the participant on a bye with
  `TPN · name` options, local structural checks and whole-draft save; table numbers and bye
  types stay fixed while rematches and colour issues remain non-blocking warnings.
- Verified snapshots before generation, regeneration, imports, restores and retroactive edits.

### Projector and PDF documents

- Separate read-only `PROJECTOR` window: pairings or standings, round selection, quick filters,
  light/dark high-contrast themes, persisted display/bounds/fullscreen, virtualised long lists,
  optional auto-scroll that pauses on interaction and respects `prefers-reduced-motion`.
- Scope-minimal refresh after each committed Admin change; full resync on open/reload.
- Native A4 PDF exports through Electron `printToPDF` and a hidden `PRINT`-role window:
  - Lista iscritti (roster)
  - Abbinamenti del turno (pairings, all team boards)
  - Segnapunti (blank cut-out score sheets)
  - Classifica (standings, quick filters preserving absolute rank)
  - Tabellone incrociato (landscape crosstable, individual/team, double rounds, colours/rounds)
- Repeated headers/footers, controlled page breaks, overflow guard (`PRINT_LAYOUT_OVERFLOW`),
  embedded local fonts, selectable text and atomic temp-file saves.

### Operations

- Local CSV/XLSX import with Italian/English header aliases, preview, duplicate strategy and row
  error reporting; XLSX formulas/macros/VBA are never executed.
- Verified Online Backup snapshots in `backups/` next to the tournament `.db`, rotation of
  app-created backups only, restore with re-verification and audit entry, and safe deletion of
  a single app-created backup from **Copie di sicurezza** (confirmation, strict file-name
  containment, own sidecars only, active database untouched).
- Versioned JSON portability (`arbiterdesk-tournament` schema v1) and `.db` import/export.
- Recent-tournament list cleanup: remove an entry (including one with a missing file) without
  deleting or altering the tournament `.db`.
- Audit log and monotonic revision counter for every mutation; single-writer command queue.
- Read-only **Attività** workspace tab to inspect the append-only audit log with Italian action
  labels, entity names, technical details, pagination and total count.
- Full draft pairing editor in **Turni** (`Modifica abbinamenti`) for unpublished drafts, with
  valid table swaps, local duplicate/self-pairing validation, manual-origin persistence and
  restore of the original draft; the packaged offline smoke drives these CRUD flows through
  the real UI in addition to the existing round, projector and PDF checks.
- Built-in Italian user manual (**Manuale utente** in the header or `F1`, `Esc` to close) with
  13 practical sections, ordered sidebar index, instant local search, `<kbd>` keyboard badges,
  “Quando usarlo”/“Attenzione” callouts and concrete examples. It works fully offline, never
  reads tournament data and is verified in the packaged offline smoke.

## Quick start (developers)

Requirements:

- Windows 10/11 x64
- Node.js **>= 22.12** and npm (the committed `package-lock.json` is authoritative)
- Git
- Optional: Visual Studio Build Tools / C++ workload for a source rebuild of `better-sqlite3`.
  Without them ArbiterDesk uses the ABI-stable Node-API prebuild and verifies it under Electron.

```bash
npm ci
npm run rebuild
npm run dev
```

`npm run rebuild` attempts a source rebuild through `@electron/rebuild`; if no C++ toolchain
is present it verifies the shipped Node-API prebuild by loading `better-sqlite3` inside the
Electron binary. `npm run rebuild:source` forces a source build.

### Commands

| Command | Description |
|---|---|
| `npm run dev` | Electron + Vite development with HMR |
| `npm run typecheck` | Strict TypeScript checks (Main/preload/shared and renderer) |
| `npm test` | Full Vitest suite (unit, property and integration) |
| `npm run test:unit` | Unit and property tests only (pure, no database) |
| `npm run test:integration` | Integration tests on temporary SQLite files |
| `npm run build` | Production bundles into ignored `out/` |
| `npm run rebuild` | Best-effort Electron source rebuild, verified N-API fallback |
| `npm run rebuild:source` | Force `@electron/rebuild` (needs C++ build tools) |
| `npm run rebuild:node` | Rebuild `better-sqlite3` for local Node (then run `npm run rebuild`) |
| `npm run dist` | `rebuild` + `build` + electron-builder (NSIS per-user and portable, `--publish never`) |
| `npm run smoke:main` | SQLite pragmas/persistence smoke through Electron's ABI |
| `npm run smoke:rounds` | Round-manager integration flow on temporary databases |
| `npm run smoke:step6` | Projector runtime sync/security and every PDF export in temp dirs |
| `npm run smoke:packaged` | Offline smoke against the packaged executable (see below) |

### Node ABI vs Electron ABI

`better-sqlite3` 13 ships Node-API prebuilds that are ABI-stable across Node and Electron.
If a Node-hosted test or tool ever rebuilds it from source for the system Node ABI, run
`npm run rebuild` before launching Electron; `npm run dist` also runs `npm run rebuild` before
packaging and `npm run smoke:packaged` verifies the packaged app opens SQLite successfully.

## Packaging for Windows

`electron-builder.yml` builds two unsigned x64 artifacts in ignored `release/`:

```text
release/ArbiterDesk-Setup-0.1.0-x64.exe      # NSIS installer, per-user (no admin required)
release/ArbiterDesk-Portable-0.1.0-x64.exe   # portable one-file executable
```

- `appId: com.arbiterdesk.app`, `productName: ArbiterDesk`, local icons under `resources/`.
- Explicit `files` include `out/**/*` and `package.json`; `publish: null`, `--publish never`,
  no auto-updater dependency or update service.
- `asarUnpack` keeps `node_modules/better-sqlite3/**`, all `*.node` binaries,
  `node_modules/edmonds-blossom/**` and `out/main/{workers,chunks}/**` outside `app.asar`.
- Main resolves the native addon explicitly from `resources/app.asar.unpacked` and passes it
  as `better-sqlite3`'s `nativeBinding`; the pairing worker also resolves to the unpacked copy.
  `app:health` reports both paths and `packaged: true` for diagnostics.
- Migrations are embedded in the Main bundle; renderer pages, preloads (`index`, `projector`,
  `print`) and local fonts are loaded from the packaged `out/` tree with production CSP
  `connect-src 'none'`.
- Database files and `backups/` live where the user chooses them; `preferences.json` and
  `projector.json` live in the writable `%APPDATA%\ArbiterDesk` user-data directory. Nothing
  writable is stored in the installation folder or inside `app.asar`.
- `release/`, `dist/`, `out/`, `*.db`, WAL/SHM files and `backups/` are git-ignored. Installers
  and databases are never committed.

`npm run smoke:packaged` launches the packaged `release/win-unpacked/ArbiterDesk.exe` with a
temporary user-data directory and hostname resolution disabled, drives the real IPC bridge and
native Win32 Save/Open dialogs, generates PDF/JSON exports and backups, restarts the executable to prove
persistence, restores a snapshot and reopens a historical result. It also asserts that no
`ERR_FILE_NOT_FOUND`, ABI mismatch or HTTP(S) request appears. See `docs/testing.md`.

### GitHub Actions

`.github/workflows/ci.yml` runs on Windows: `npm ci`, `npm run typecheck`, `npm test`,
`npm run build`, `npm run smoke:main`, plus a packaging job that runs `npm run dist` and uploads
the installer/portable artifacts as workflow artifacts (never as a GitHub Release and without
secrets or credentials).

## Using ArbiterDesk on Windows (offline)

1. Run `ArbiterDesk-Setup-0.1.0-x64.exe` (per-user install, no admin prompt) or start
   `ArbiterDesk-Portable-0.1.0-x64.exe`.
2. Choose **Nuovo torneo** to create an individual or team tournament; select where the `.db`
   file is saved. Nothing is written into Program Files.
3. Add players/teams manually or import a CSV/XLSX file. To try the app immediately, use
   **Importa JSON** on the home screen and select [`examples/demo-tournament.json`](examples/demo-tournament.json):
   a fictional 8-player Swiss tournament with two completed rounds.
4. Run rounds from **Turni**: generate, check warnings, publish, enter results (keyboard
   shortcuts are shown in the sidebar), complete and generate the next round.
5. Open **Proiettore** and choose a display (a connected secondary screen is preferred by
   default), view, round, theme and optional auto-scroll. Click **Stampe e PDF** for native A4
   documents.
6. Use **Backup** to create/restore verified snapshots, export `.db`/JSON and keep a copy of the
   `.db` or JSON outside the machine if desired. In **Tornei recenti**, **Rimuovi dai recenti**
   cleans the recent list without deleting the tournament file.

No Internet connection is needed at any point after installation. The production renderer CSP
sets `connect-src 'none'` and the Electron session blocks every HTTP(S)/WebSocket request.
Preferences (recent files, last directories, projector bounds/theme) are stored in
`%APPDATA%\ArbiterDesk` (`preferences.json`, `projector.json`).

## Architecture

```mermaid
flowchart LR
    Admin["Admin renderer<br/>React + Tailwind + local fonts"] --> Preload["Typed preload bridge<br/>window.arbiterDesk"]
    Projector["Projector window<br/>read-only preload"] --> Main["Electron Main process"]
    Print["Hidden print window<br/>PRINT role"] --> Main
    Preload --> Main
    Main --> IPC["IPC guards + DTO validation<br/>ADMIN / PROJECTOR / PRINT roles"]
    IPC --> Services["Tournament services<br/>single-writer CommandQueue"]
    Services --> SQLite["SQLite (better-sqlite3)<br/>one .db per tournament, WAL"]
    Services --> Snapshots["Verified snapshots<br/>SQLite Online Backup"]
    Services --> Worker["worker_threads<br/>pure Swiss pairing engine"]
    Services --> Projection["Projector read model<br/>scope-minimal snapshots"]
    Services --> PDF["Immutable print models<br/>printToPDF A4"]
    Core["Pure core<br/>pairing · standings · rounds · print"] -.-> Services
    Core -.-> Worker
```

- **Main process** owns SQLite, the native addon, snapshots, projectors, dialogs and PDF
  generation. **Renderers** are sandboxed (`contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`, `webSecurity: true`), have no Node globals, no filesystem access and no SQL.
- **IPC**: every privileged call goes through a narrow `contextBridge` API. Main validates the
  sender `webContents` role and every DTO before touching a service. Mutating channels require
  `ADMIN`; the projector is `PROJECTOR` and read-only; the hidden print window is `PRINT` and
  can only fetch its immutable document and report readiness. No channel accepts a filesystem
  path from the renderer: files are chosen and written through native dialogs in Main.
- **Projector**: `projector.html` uses `window.arbiterProjector` (`getSnapshot`,
  `onTournamentUpdated`, `onProjectorUpdated`). On `tournament:updated` it compares
  `tournamentId`/`revision`, ignores stale and backup/export events, reloads only mapped scopes
  (`TOURNAMENT`/`PAIRINGS`/`STANDINGS`) and performs a full reload on restore/close.
- **Print**: `print.html` receives one immutable `PrintDocument` captured from a single
  serialised DB read, waits for local fonts and layout frames, reports overflow and calls
  `webContents.printToPDF` on a hidden `PRINT` window. Live updates never alter an in-flight
  PDF.
- **Pure core** under `src/core/{pairing,standings,rounds,print}` imports no Electron,
  filesystem or SQLite modules and is deterministic and tested without Electron.

### File-per-tournament, WAL and Online Backup

- Each tournament is one `.db` SQLite file with `foreign_keys = ON`, `journal_mode = WAL`,
  `synchronous = FULL` and `busy_timeout = 5000`.
- Every mutation runs in one transaction, increments `tournaments.revision`, appends
  `audit_log`, commits and only then broadcasts `tournament:updated`. A failed task rolls back
  data, revision and audit.
- Because WAL can hold committed pages not yet in the main file, snapshots and `.db` exports are
  never raw copies: they use `better-sqlite3`'s SQLite Online Backup API (`database.backup()`),
  followed by `PRAGMA quick_check` and atomic rename into `backups/`.
- Restore verifies candidate `quick_check` and tournament id, snapshots the current file as
  `RESTORE`, closes the connection, atomically replaces the file and sidecars, reopens and
  broadcasts `RESTORE`.
- JSON export is versioned (`format: arbiterdesk-tournament`, `schemaVersion: 1`) with raw
  `_x2` scores and all tables; JSON import validates types, rulesets and referential integrity
  before writing to a temporary database and atomically moving it into place.
- Schema v1 is documented in [`docs/database.md`](docs/database.md). No schema migration was
  required for projector or print features.

### Determinism and testing

- Pure TypeScript engines are deterministic and independent from Electron, filesystem and
  clock; seeded randomness is the only random input.
- Vitest covers unit fixtures, fast-check properties (pairing/standings invariants, matching
  oracle, determinism), SQLite integration tests on temporary files and IPC role/DTO guards.
- `npm run smoke:step6` generates every PDF kind and exercises projector runtime sync.
- `npm run smoke:packaged` tests the actual packaged executable offline, including the
  unpacked `better-sqlite3` prebuild, pairing worker, SQLite persistence, projector, PDF/JSON
  exports, backup/restore, historical result reopening, the built-in Italian user manual and
  restart persistence.

See [`docs/testing.md`](docs/testing.md) for the complete matrix and the distinction between
automated checks and manual desktop checks.

## Regulatory scope and disclaimer

ArbiterDesk uses two explicit, versioned rulesets:

- **`CUSTOM_WEIGHTED_SWISS_V1`** — a deterministic weighted Swiss system inspired by FIDE
  Swiss rules C.04.1 (score groups, S1/S2, downfloaters, colour preferences, weighted Blossom
  matching). It is **not** a certified implementation of the FIDE Dutch C.04.3 system and must
  not be represented as one.
- **`SIMPLIFIED_C07_V1`** — implements the requested tie-break families/codes: Buchholz
  cut-1 (`BH-C1`), Buchholz (`BH`), Sonneborn-Berger / team EMGSB (`SB`), game points (`GP`),
  direct encounter (`DE`), wins (`WIN`) and wins with Black (`BWG`), with custom rules for
  unplayed rounds, byes/forfeits and `WIN` (not the FIDE 2026 `WIN` definition). It is **not**
  the complete FIDE C.07 2026 regulation.

No FIDE or FSI certification is claimed. Official references for the rules ArbiterDesk is
inspired by:

- [FIDE Handbook](https://handbook.fide.com/)
- [FIDE Swiss Rules C.04.1 — Basic rules for Swiss Systems](https://handbook.fide.com/chapter/C0401)
- [FIDE Swiss Rules C.04.3 — FIDE (Dutch) System](https://handbook.fide.com/chapter/C0403)
- [FIDE Tie-Break Regulations C.07](https://handbook.fide.com/chapter/C07)
- [FIDE Ratings](https://ratings.fide.com/)

ArbiterDesk is an independent project. It uses no proprietary code, assets or branding from
Vega or VegaTeam.

## Example data

[`examples/demo-tournament.json`](examples/demo-tournament.json) is a portable JSON export
containing only fictitious data: eight players named “Giocatore Uno”…“Giocatore Otto”, two
completed Swiss rounds and fictional results. Import it from the home screen with **Importa
JSON** or validate it with `npm run test:integration`.

## Known limitations and roadmap

Known limitations:

- Weighted Blossom matching is O(n³) worst-case. Swiss generation runs in a worker thread with
  a 60-second guard; extremely large fields can return `COST_OVERFLOW` rather than overflow
  numbers, and pairing costs are safe integers.
- No online FIDE rating download or remote lookup: ratings, titles and federations are entered
  manually or imported from local files. The app is intentionally 100% offline.
- Round-robin late entry after round 1 is rejected (`ROUND_ROBIN_LATE_ENTRY`): the Berger
  schedule is canonical and cannot be silently extended; create a new tournament or reset the
  schedule.
- Round-robin `total_rounds` is advisory; the generated Berger schedule length is authoritative.
- `xlsx@0.18.5` has a known high-severity npm advisory (prototype pollution/ReDoS) with no npm
  fix available. XLSX parsing is local, formulas/macros/VBA are disabled and only files chosen
  by the organiser are read; treat this as a declared residual risk until SheetJS publishes a
  fixed npm release.
- Builds are currently unsigned Windows artifacts (NSIS/portable); Windows SmartScreen may
  show a warning. Code signing is not configured and there is no auto-updater or automatic
  release publishing.
- PDFs are standard tagged Chromium PDFs with embedded local fonts and selectable text, not
  PDF/A archival documents.
- Projector read models and canonical stale hashes are recomputed on demand (no persistent
  cache); admin tables are not virtualised (projector lists are). Very large tournaments may
  need a cached read model later.
- The projector auto-scroll loops to the top after a short pause and is intentionally disabled
  under `prefers-reduced-motion: reduce`.
- Native save dialogs and real second-monitor fullscreen placement are wired through Electron
  and covered by automated packaging/native-dialog/runtime checks where possible; physical multi-monitor
  placement remains a manual desktop check.
- No FIDE/FSI certification is claimed.

Roadmap ideas:

- Cached read models for very large fields and optional full FIDE Dutch C.04.3 research mode.
- Signed Windows builds and MSI/enterprise deployment options (still no auto-updates).
- Additional export languages/templates and PDF/A archival option.
- Optional local ratings database import with explicit versioning.

## License

ArbiterDesk is released under the [MIT License](LICENSE). Third-party dependencies retain their
own licenses: Electron (MIT), React (MIT), Tailwind CSS (MIT), Lucide (ISC), Inter and
JetBrains Mono (SIL OFL 1.1), better-sqlite3 (MIT), edmonds-blossom (MIT), papaparse (MIT),
xlsx (Apache-2.0), electron-builder and build tooling (MIT/ISC/Apache-2.0). The MIT license is
compatible with these dependencies.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — process model, packaging, native paths, lifecycle
- [`docs/database.md`](docs/database.md) — schema v1, WAL, snapshots, portability, user storage
- [`docs/rules.md`](docs/rules.md) — pairing, colour, bye, standings, round, projector, PDF rules
- [`docs/ipc.md`](docs/ipc.md) — channels, role guards, flows, file access
- [`docs/testing.md`](docs/testing.md) — automated/manual test matrix and smoke details
- [`AGENTS.md`](AGENTS.md) — implementation log and constraints
- [`examples/demo-tournament.json`](examples/demo-tournament.json) — fictional import example

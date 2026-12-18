# AGENTS.md — ArbiterDesk

> Read this file at the start of every Build session. It is the primary context source.
> Update it at the end of every step, together with tests and documentation.

## 1. Project

**ArbiterDesk** is a Windows-first, 100% offline Electron desktop application for managing
individual and team chess tournaments. It is an independent project, not a clone of Vega or
VegaTeam, and must not use their proprietary code or assets.

Repository: `arbiter-desk`

Current status: **Step 7 + CRUD audit complete; offline user manual complete and verified in the
packaged app.** The pure pairing and standings engines, SQLite migration, Main services, secure
IPC, dashboard, roster/team management, CSV/XLSX import, backups, portability, the operational
round manager (including full draft pairing editor), the read-only **Attività** audit log, the
read-only synchronized projector window, native A4 PDF documents (roster, pairings, score
sheets, standings, crosstable), Windows electron-builder packaging (NSIS per-user + portable,
unpacked native/worker paths), offline packaged smoke covering the CRUD UI flows and portfolio
documentation are implemented and tested. The Italian user-guide content (13 complete sections
using real UI labels, callouts and examples), local search, the integrated `UserGuide` modal
(header button and `F1` toggle) and its packaged offline smoke are implemented and tested.

## 2. Non-negotiable constraints

- 100% offline: no remote API, CDN, font, telemetry, crash reporter, update service,
  auto-updater or external asset. Packaging has `publish: null` and uses `--publish never`.
- Local SQLite database per tournament, copyable as a single file; in packaged builds
  databases, `backups/`, `preferences.json` and `projector.json` live only in user-writable
  directories, never in the installation folder or `app.asar`.
- `better-sqlite3` and the pairing worker load from `resources/app.asar.unpacked` in packaged
  builds; release/installer artifacts are never committed.
- No artificial limits on players, teams, rounds or boards per team.
- `better-sqlite3` may be loaded only in the Electron Main process.
- Renderer has no Node.js, no SQLite and no arbitrary filesystem access.
- All game and match scores are stored and accumulated as integer half-points (`_x2`).
- Chess engines must be deterministic, pure and testable without Electron.
- Snapshot before every round generation/regeneration and every retroactive recalculation.
- Manual arbitration overrides are allowed but must be visible, recorded and auditable.
- The projector is read-only: Main rejects every mutation/admin call from a `PROJECTOR`
  window; the hidden print window (`PRINT` role) only receives one immutable document.
- Never claim FIDE Dutch C.04.3 certification or complete FIDE C.07 2026 compliance.

## 3. Fixed stack and versions

- Electron `45.7.0`
- electron-vite `5.0.0`
- Vite `7.3.8`
- React `18.3.1`
- TypeScript `5.9.3` with strict mode
- Tailwind CSS `3.4.19`
- Lucide React `1.91.0`
- `@fontsource/inter` `5.3.2`, `@fontsource/jetbrains-mono` `5.3.1`
- `better-sqlite3` `13.2.0`
- `@electron/rebuild` `4.2.1`
- Vitest `4.1.12`
- `fast-check` `4.5.0`
- `edmonds-blossom` `1.0.0` + `@types/edmonds-blossom` `1.0.4`
- `papaparse` `5.7.1` + `@types/papaparse` `5.5.3`
- `xlsx` `0.18.5`
- `electron-builder` `26.18.0` (devDependency, Windows x64 NSIS + portable packaging)

Versions are pinned exactly. `package-lock.json` is committed and must not be ignored.

## 4. Architecture

```text
Admin renderer (React) ──┐
Projector renderer ──────┼── preload/contextBridge ── Main process
                         │                              ├─ IPC validation
                         │                              ├─ tournament services
                         │                              ├─ SQLite owner
                         │                              ├─ snapshots / print / PDF
                         │                              └─ pairing worker (pure Swiss engine)
                         │
                         └── worker thread: deterministic pairing
```

Current implementation:

- `src/main/index.ts` — app lifecycle, single-instance lock, global window hardening.
- `electron-builder.yml` — Windows x64 NSIS per-user + portable config, local icons,
  explicit files, `asarUnpack` for better-sqlite3/`.node`/edmonds-blossom/worker/chunks,
  `npmRebuild: false`, `publish: null`.
- `.github/workflows/ci.yml` — Windows CI: npm ci, typecheck, test, build, smoke:main;
  packaging job runs `npm run dist` and uploads workflow artifacts only.
- `src/main/windows/{mainWindow,projectorWindow,printWindow,loadRendererPage}.ts` — secure
  admin/projector windows, hidden print document window and multi-page renderer loader.
- `src/main/security/hardenSession.ts` — denies remote network, permissions, downloads.
- `src/main/security/networkPolicy.ts` — pure allow/deny policy with tests.
- `src/main/security/trustedSenders.ts` — IPC sender allowlist with `ADMIN`/`PROJECTOR`/`PRINT`
  roles.
- `src/main/ipc/router.ts` — typed IPC handlers, DTO validation, sender-role guards, native
  dialogs and health diagnostics (`packaged`, `nativeModulePath`, `pairingWorkerPath`).
- `src/main/ipc/broadcast.ts` — post-commit `tournament:updated` fan-out.
- `src/main/db/connection.ts` — SQLite factory, pragmas, `DatabaseManager`, explicit
  Node-API prebuild resolution (`nativeBinding` from `app.asar.unpacked` when packaged).
- `src/main/db/migrations/v1.ts` + `migrate.ts` — complete schema v1 migration runner.
- `src/main/db/repositories` — prepared-statement tournament, team, player, audit, round,
  match, game and pairing-warning reads/writes.
- `src/main/services` — session/command queue, tournament, player, team, preferences, dialogs,
  import, backup/restore, JSON portability, the round manager (`roundService`, `roundData`,
  `pairingRunner`), `projectorService` (window/prefs/read model) and `printService` +
  `printData` (immutable model, hidden print window, `printToPDF`, atomic save).
- `src/main/workers/pairingWorker.ts` — worker entry point for the pure Swiss engine.
- `src/preload/index.ts` — typed `window.arbiterDesk` bridge (`rounds`, admin projector and
  PDF export); `projector.ts` read-only `window.arbiterProjector`; `print.ts` narrow
  `window.arbiterPrint`. All three are self-contained sandboxed preload files.
- `src/renderer/projector.html` + `src/projector/*` — virtualised, high-contrast read-only
  projector (pairings/standings, themes, auto-scroll, reduced-motion).
- `src/renderer/print.html` + `src/print/*` — hidden immutable-document print renderer with
  A4 `@page`/`@media print`, repeated headers, controlled page breaks, cut-out score sheets
  and landscape crosstable.
- `src/renderer/src/features` — admin dashboard, tournament form, players/teams CRUD,
  import wizard, backups, portability, round manager, standings, `ProjectorModal`,
  `PrintModal` and shared `FilterControls`.
- `src/renderer/src/lib/guide` — typed Italian manual content (13 complete sections: welcome,
  first start, settings, players/teams/import, rounds, pairings, results, reopen/corrections,
  standings/tie-breaks, projector, print/PDF, security/backups/audit, FAQ), ordered index,
  block model (paragraphs, steps, lists, callouts, examples, keyboard badges) and deterministic
  local search; no Electron, IPC, network or tournament-data dependency.
- `src/renderer/src/components/UserGuide.tsx` + `App.tsx` — wide guide modal over the current
  admin page with sidebar index, instant local search, contextual `sectionId`, `<kbd>` badges,
  “Quando usarlo”/“Attenzione” callouts and “Torna all’indice completo”; persistent header
  **Manuale utente** button (book icon, tooltip `Manuale utente (F1)`) and global `F1`
  toggle (ignored while typing in inputs/selects/textareas or when another modal is open).
  `Esc` closes via the existing `Modal`. Projector and print renderers are untouched.
- `src/shared` — IPC/domain types, `print.ts` document contracts and `projector.ts`
  read-only/reload contracts, plus `_x2` score helpers.
- `src/core/pairing` — pure ranking, availability/BYE, colours, weighted Swiss, Berger and
  team-board helpers.
- `src/core/standings` — pure scoring, encounter ledger, BH/BH-C1/SB/GP/DE/WIN/BWG, group
  partitioning and deterministic traces.
- `src/core/rounds` — pure round history, cached-match scoring, draft validation and
  non-blocking warning analysis.
- `src/core/print` — pure quick filters, paginated roster/pairings/score-sheet/standings/
  crosstable builders and safe PDF naming.
- `src/core/utils` — deterministic compare helpers, Mulberry32 seeded PRNG and canonical
  JSON/hash helpers.

Implemented and remaining architecture:

- Main owns a single-writer command queue and one open tournament connection.
- Every mutation runs in a transaction, increments `tournaments.revision`, appends
  `audit_log`, commits, then broadcasts `tournament:updated` to all windows.
- The projector is a separate `BrowserWindow` with a read-only preload registered as
  `PROJECTOR`; Main rejects mutations and projector admin calls from it. The hidden print
  window is `PRINT` and only accesses its immutable job document and readiness signal.
- Swiss pairing runs in `worker_threads`; Berger generation is deterministic and cheap enough
  to run in process. The worker receives only a plain pairing snapshot.
- A pairing computed by the worker is committed only if the tournament revision still matches
  the revision captured before the worker started.
- Engine modules under `src/core/pairing`, `src/core/standings`, `src/core/rounds` and
  `src/core/print` have no Electron, filesystem or SQLite imports.
- Packaged build: electron-builder asar with `app.asar.unpacked/node_modules/better-sqlite3/**`,
  `node_modules/edmonds-blossom/**`, `out/main/workers/**`, `out/main/chunks/**`; Main resolves
  the unpacked prebuild explicitly and `pairingRunner.resolveWorkerFile` redirects the worker
  path to `app.asar.unpacked`. Migrations are embedded in `out/main/index.js`; renderer pages,
  self-contained preloads and local fonts load from `app.asar/out/` with production CSP.

## 5. Folder structure

```text
docs/                 architecture, database, ipc, rules, testing, screenshots/
examples/             demo-tournament.json (fictional importable tournament)
resources/            icon.ico, icon.png (local app/packaging icons)
.github/workflows/    ci.yml (Windows verify + package artifacts)
scripts/              smoke-main.mjs, smoke-rounds (npm), smoke-step6.mjs + harnesses,
                      smoke-worker.cjs, smoke-packaged.mjs, rebuild-native.mjs, verify-native.cjs
src/
  core/
    pairing/          ranking, availability, colours, matching, Swiss, Berger, team boards
    standings/        scoring, encounters, tie-breaks, ranking, traces
    rounds/           round history, cached scoring, draft validation, warning analysis
    print/            filters, roster, pairings, score sheets, standings, crosstable, naming
    utils/            deterministic compare, seeded PRNG, canonical JSON/hash
    types.ts          pure engine contracts
    index.ts          public engine exports
  main/
    db/               connection, migrations, mappers, repositories
    ipc/              router, DTO validation, post-commit broadcast
    security/         network, session, sender roles
    services/         session/queue, tournament, player, team, import, backup, JSON, round
                      manager, projector, print/PDF
    windows/          main/projector/print window factories and page loader
    workers/          pairingWorker.ts (pure Swiss engine in a worker thread)
  preload/            index.ts, projector.ts (read-only), print.ts (job hand-off)
  renderer/           index.html admin SPA, projector.html, print.html and renderer src
  shared/             IPC/domain/print/projector types, half-point helpers
tests/
  unit/               pure Vitest tests (engines, print builders, projector sync, DTOs,
                      packaging path resolution)
  property/           fast-check pairing/standings invariants
  integration/        migrations, repositories, services, import, backup, portability, rounds,
                      projector read model/print model, IPC role guard, example tournament
AGENTS.md
LICENSE
README.md
electron-builder.yml
electron.vite.config.ts
vitest.config.ts
```

## 6. Commands and native ABI

```bash
npm ci
npm run dev
npm run typecheck
npm test
npm run test:unit       # unit + property tests only
npm run test:integration
npm run test:watch
npm run build
npm run rebuild        # best-effort source rebuild + verified N-API fallback
npm run rebuild:source # force @electron/rebuild (requires C++ build tools)
npm run rebuild:node   # better-sqlite3 for local Node (then run rebuild before Electron)
npm run dist           # rebuild + build + electron-builder NSIS/portable, --publish never
npm run smoke:main
npm run smoke:rounds   # full round-manager integration flow
npm run smoke:step6    # projector runtime sync/security + all PDF exports (temp only)
npm run smoke:packaged # offline packaged exe smoke (requires dist/win-unpacked)
```

ABI rule:

- Electron and system Node can have different ABIs.
- `better-sqlite3` 13 ships Node-API prebuilds that are ABI-stable across both runtimes.
- `npm run rebuild` attempts a source rebuild through `@electron/rebuild`; if no C++ toolchain
  is available, it verifies the shipped prebuild by loading the module inside Electron.
- `npm run rebuild:source` forces a source rebuild and is the correct command after installing
  Visual Studio Build Tools.
- Node-hosted database tests built from source require `npm run rebuild:node`, then
  `npm run rebuild` again for Electron.
- Step 1–3 Vitest tests are pure; Step 4–7 integration tests load `better-sqlite3` on temporary
  files and use the ABI-stable Node-API prebuild.
- `npm run smoke:step6` requires `npm run build` first: it bundles temporary Electron harnesses
  into the ignored `out/` folder, generates PDFs and projector runtime checks with temp
  `userData`, then removes all generated harness/PDF artifacts.
- `npm run smoke:main` bundles the real connection module and runs it through the Electron
  binary with `ELECTRON_RUN_AS_NODE=1`, so it always uses the Electron ABI.
- `npm run build` emits `out/main/workers/pairingWorker.js` plus a shared chunk; the worker
  runs as a Node worker thread from the built output. `npm run dist` = `npm run rebuild &&
  npm run build && electron-builder --win --publish never`; `asarUnpack` keeps better-sqlite3,
  `.node`, edmonds-blossom, worker and chunk outside `app.asar`, and the packaged Main resolves
  those unpacked paths explicitly. `npm run smoke:packaged` drives the built
  `release/win-unpacked/ArbiterDesk.exe` offline with real Win32 Save/Open dialogs and temp userData.

## 7. SQLite schema v1 (implemented in `src/main/db/migrations/v1.ts`)

Conventions: IDs `TEXT` UUID, timestamps `TEXT` ISO-8601 UTC, booleans `INTEGER` 0/1, JSON
`TEXT`, scores `INTEGER` `_x2`. `PRAGMA foreign_keys = ON`, `journal_mode = WAL`,
`synchronous = FULL`, `busy_timeout = 5000`.

```sql
CREATE TABLE schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE tournaments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('INDIVIDUAL','TEAM')),
  pairing_system TEXT NOT NULL CHECK (pairing_system IN ('SWISS','ROUND_ROBIN')),
  pairing_ruleset TEXT NOT NULL,
  tiebreak_ruleset TEXT NOT NULL,
  round_robin_cycles INTEGER NOT NULL DEFAULT 1 CHECK (round_robin_cycles IN (1,2)),
  total_rounds INTEGER NOT NULL CHECK (total_rounds >= 1),
  boards_per_team INTEGER NOT NULL DEFAULT 4 CHECK (boards_per_team >= 1),
  enforce_board_order INTEGER NOT NULL DEFAULT 1 CHECK (enforce_board_order IN (0,1)),
  scoring_game TEXT NOT NULL CHECK (scoring_game IN ('1-0.5-0','3-1-0')),
  scoring_match TEXT NOT NULL CHECK (scoring_match IN ('2-1-0','3-1-0')),
  initial_ranking_rule TEXT NOT NULL,
  initial_seed TEXT,
  initial_color TEXT NOT NULL DEFAULT 'W' CHECK (initial_color IN ('W','B')),
  tie_breaks TEXT NOT NULL,
  bye_points_mode REAL NOT NULL DEFAULT 0 CHECK (bye_points_mode IN (0,0.5)),
  category_reference_year INTEGER,
  status TEXT NOT NULL CHECK (status IN ('SETUP','ACTIVE','COMPLETED')),
  revision INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE teams (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  tpn INTEGER NOT NULL CHECK (tpn >= 1),
  name TEXT NOT NULL,
  club TEXT,
  average_elo REAL NOT NULL DEFAULT 0,
  average_elo_sum INTEGER NOT NULL DEFAULT 0,
  average_elo_count INTEGER NOT NULL DEFAULT 0,
  is_withdrawn INTEGER NOT NULL DEFAULT 0 CHECK (is_withdrawn IN (0,1)),
  paused_rounds TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  UNIQUE (tournament_id, tpn)
);

CREATE TABLE players (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  team_id TEXT REFERENCES teams(id) ON DELETE RESTRICT,
  tpn INTEGER,
  roster_order INTEGER CHECK (roster_order >= 1),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT 'M' CHECK (gender IN ('M','F')),
  birth_year INTEGER,
  title_category TEXT NOT NULL DEFAULT 'NC',
  elo_fide INTEGER NOT NULL DEFAULT 0 CHECK (elo_fide >= 0),
  elo_fsi INTEGER NOT NULL DEFAULT 0 CHECK (elo_fsi >= 0),
  federation TEXT NOT NULL DEFAULT 'ITA',
  fide_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  paused_rounds TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (tournament_id, tpn),
  UNIQUE (team_id, roster_order)
);

CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  status TEXT NOT NULL CHECK (status IN ('DRAFT','PUBLISHED','COMPLETED')),
  engine_version TEXT,
  input_hash TEXT,
  pairing_seed TEXT,
  generated_at TEXT,
  published_at TEXT,
  completed_at TEXT,
  UNIQUE (tournament_id, round_number)
);

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  table_number INTEGER NOT NULL CHECK (table_number >= 1),
  white_entity_id TEXT NOT NULL,
  black_entity_id TEXT,
  white_match_pts_x2 INTEGER NOT NULL DEFAULT 0,
  black_match_pts_x2 INTEGER NOT NULL DEFAULT 0,
  white_board_pts_x2 INTEGER NOT NULL DEFAULT 0,
  black_board_pts_x2 INTEGER NOT NULL DEFAULT 0,
  bye_type TEXT NOT NULL DEFAULT 'NONE'
    CHECK (bye_type IN ('NONE','PAIRING_BYE','REQUESTED_BYE','FORFEIT','SCHEDULED_BYE')),
  origin TEXT NOT NULL DEFAULT 'ENGINE'
    CHECK (origin IN ('ENGINE','MANUAL','BERGER','LATE_ENTRY','ABSENCE')),
  is_manual INTEGER NOT NULL DEFAULT 0 CHECK (is_manual IN (0,1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (round_id, table_number),
  CHECK (white_entity_id <> black_entity_id)
);

CREATE TABLE games (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches(id),
  board_number INTEGER NOT NULL CHECK (board_number >= 1),
  white_player_id TEXT REFERENCES players(id) ON DELETE RESTRICT,
  black_player_id TEXT REFERENCES players(id) ON DELETE RESTRICT,
  result TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (result IN ('PENDING','1-0','0-1','1/2-1/2','1F-0F','0F-1F','0F-0F','BYE')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (match_id, board_number)
);

CREATE TABLE pairing_warnings (
  id TEXT PRIMARY KEY,
  round_id TEXT NOT NULL REFERENCES rounds(id),
  match_id TEXT REFERENCES matches(id),
  entity_id TEXT,
  code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO','WARNING','ERROR')),
  details_json TEXT NOT NULL,
  acknowledged INTEGER NOT NULL DEFAULT 0 CHECK (acknowledged IN (0,1)),
  created_at TEXT NOT NULL
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  tournament_id TEXT NOT NULL REFERENCES tournaments(id),
  revision INTEGER NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

Indexes: `teams(tournament_id, tpn)`, `teams(tournament_id, is_withdrawn)`,
`players(tournament_id, tpn)`, `players(team_id, roster_order)`,
`players(tournament_id, is_active)`, `matches(round_id)`, `matches(white_entity_id)`,
`matches(black_entity_id)`, `games(match_id)`, `games(white_player_id)`,
`games(black_player_id)`, `pairing_warnings(round_id)`, `audit_log(tournament_id, revision)`.

Migration runner: embedded `v1`, `schema_migrations` row, `PRAGMA user_version = 1`, per-migration
transaction and schema verification. Opening a file applies pending migrations and rejects an
unknown newer version.

Session contract: one connection, one `CommandQueue`, one logical tournament row per file.
Every mutation increments `tournaments.revision`, updates `updated_at`, appends `audit_log` and
commits before broadcast. A failed task rolls back data, revision and audit.

## 8. Scores and rulesets

Scores are integer half-points:

| Display | `_x2` |
|---|---:|
| 0 | 0 |
| 0.5 | 1 |
| 1.0 | 2 |
| 1.5 | 3 |
| 2.0 | 4 |
| 3.0 | 6 |

Ruleset identifiers:

- `pairing_ruleset = CUSTOM_WEIGHTED_SWISS_V1`
- `tiebreak_ruleset = SIMPLIFIED_C07_V1`

`CUSTOM_WEIGHTED_SWISS_V1` is inspired by FIDE C.04.1 and uses deterministic weighted
Blossom matching. It is **not** a full FIDE Dutch C.04.3 implementation.

`SIMPLIFIED_C07_V1` implements BH-C1, BH, SB, GP, DE, WIN and BWG with the custom unplayed
round rule below. It is **not** full FIDE C.07 2026 and its `WIN` is not the FIDE 2026
definition.

Tie-break values are exact integers. Primary scores, BH, BH-C1, GP and DE use `_x2`;
individual SB and team EMGSB use `_x4` because two half-point factors can produce a quarter
point; WIN and BWG are plain counts. No floating-point value is accumulated.

## 9. Critical business rules

### BYE / assenze / forfait

- Late Swiss entry at round `R > 1`: `REQUESTED_BYE` at 0 points for rounds `1..R-1`.
- Requested bye: 0 or 0.5 points according to `bye_points_mode`.
- Pairing-allocated bye (odd active pool):
  - lowest score;
  - highest TPN on ties;
  - never to a participant who already received a pairing-allocated bye or forfeit win;
  - requested bye does not make a participant ineligible;
  - no eligible participant → `BYE_ELIGIBILITY_EXHAUSTED`, never a silent second bye.
- Individual `PAIRING_BYE`: 1 point.
- Team `PAIRING_BYE`: 2 match points + `boards_per_team / 2` game points.
- Odd round robin: dummy participant and `SCHEDULED_BYE` at 0 points.
- Forfeits convert to the configured scale, add no colour history and do not increment
  `WIN`/`BWG`.

### Colours

- `color_diff = white games - black games`, from over-the-board games only.
- Forbid `|color_diff| > 2` and three consecutive equal colours in automatic pairing.
- Absolute preference: `|color_diff| >= 2` or last two played colours equal.
- Strong: `|color_diff| == 1`.
- Mild: `color_diff == 0`, alternate from the last colour.
- Tie: opposing colour furthest back, then lower TPN.
- Last-round exceptions only when mathematically unavoidable, minimal and warned.
- Teams: colours belong to the team. Home has White on odd boards, Away on even boards.
  Inverting a match swaps all board colours.

### Swiss

- Round 1: TPN `1..N`, `S1` first half, `S2` second half, pair by index.
- Later rounds: score groups, TPN order, S1/S2, downfloaters, weighted Blossom.
- No rematch at any cost.
- Integer costs, maximum cardinality first, then minimum cost.
- No greedy/Hungarian approximation on a general graph.
- No infinite retry; structured failure with involved participants.

### Round robin

- Deterministic Berger rotation with fixed pivot `N`.
- Odd field: dummy bye.
- Double cycle: reverse colours and swap last two rounds of the first cycle.
- Late entry after round 1 breaks the canonical schedule; require explicit reset or new
  tournament.

### Standings and tie-breaks

- `calculateStandings(input, throughRound?)` is pure and rebuilds every value from source
  results. It exposes rows, per-encounter ledger, tie-break contributions, ranking trace and
  warnings.
- Individual primary score is game points; team primary score is match points. Team game
  points remain available through the `GP` criterion.
- Apply configured tie-breaks in order, partitioning tied groups.
- Non-applicable criterion is skipped, not converted to zero (`GP` individual, `DE` without
  complete meetings).
- Exhausted list → ex aequo; TPN only stable display.
- Match-level `PAIRING_BYE`, `REQUESTED_BYE`, `SCHEDULED_BYE` and `FORFEIT`, and an individual
  forfeit inside a normal match, use a virtual opponent with the participant's own final
  score. A played team match keeps its real opponent even when individual boards are forfeits.
- `DE` only if every pair in the tied group has a completed over-the-board encounter; byes,
  virtual opponents and pending encounters do not count.
- `WIN`/`BWG` count over-the-board wins only. Team `WIN` requires a match victory with at
  least one over-the-board board win. Forfeit-only victories never increment them.
- A team match with any pending board awards no match points until all boards are decided;
  completed game points are still reported.
- Buchholz is not recommended in round robin; warn if selected.
- `throughRound` limits the snapshot; opponent scores are those at the end of the last
  included round.

### Standings API (Step 3)

- `calculateStandings(input, throughRound?)` returns
  `{ ok: true, result }` or `{ ok: false, error }`.
- `StandingsInput`: `participants` (`id`, `tpn`, optional display name), `rounds` with
  matches/results, and `config` (`mode`, game/match scales, bye mode, `boardsPerTeam`,
  pairing system and ordered `tieBreaks`).
- Individual matches carry `result`; team matches carry per-board `games`. A match with
  `byeType !== 'NONE'` derives its award from the rules, not from stored totals.
- `StandingsResult`: `rows`, `trace`, `warnings`, `throughRound`, `lastIncludedRound`,
  `engineVersion` and `ruleset`.
- Each row exposes rank/position/ex-aequo, primary score, game and match points, bye/forfeit
  counts, over-the-board stats, every encounter and every configured tie-break value with
  element-level contributions.

### Tournament lifecycle and roster

- `SETUP` allows configuration, roster and TPN/roster reordering. Activation requires at least
  two individual players or two team teams.
- Configuration is locked after activation; player/team corrections remain audited.
- TPN and roster order are locked once round 1 is published.
- Team average Elo uses the first `boards_per_team` active players by `roster_order`, FIDE Elo
  then FSI fallback; exact sum/count are stored.
- Transfers after start require explicit confirmation, a verified snapshot and audit. Player
  deletion is blocked when games reference the player; team deletion is blocked while a roster
  or match history exists.
- Deleting a player or team takes a destructive-operation snapshot first.

### Import and portability

- CSV/XLSX parsing is local; XLSX formulas/macros/VBA are never executed.
- Header aliases cover Italian/English names, team, club, TPN, roster, title, gender, birth
  year, Elo FIDE/FSI, federation, FIDE id and active flag.
- Duplicate strategy is selected before commit: `SKIP`, `UPDATE`, `CREATE`.
- Mass import and all JSON/database imports take a verified snapshot first.
- Import is one transaction; row errors are visible and valid rows can commit together, while
  an all-invalid file leaves revision/data/audit untouched.
- `.db` export/import uses Online Backup plus `quick_check`; JSON export/import is versioned and
  validated, including referential integrity and raw `_x2` values.
- Restore verifies the candidate and tournament id, snapshots the current file, closes,
  replaces atomically, reopens and broadcasts `RESTORE`.

### Round manager (Step 5)

- Round states: `DRAFT` (editable, unpublished), `PUBLISHED` (visible, results editable),
  `COMPLETED` (all results present, locked).
- Generation requires `ACTIVE` and, normally, the previous round `COMPLETED`. Generating with a
  `PUBLISHED` previous round requires `confirmPendingPrevious: true` and persists a
  `PREVIOUS_ROUND_NOT_COMPLETED` warning.
- Every generate/regenerate takes a verified `ROUND_GENERATION` snapshot first. A snapshot
  failure aborts before any data, revision or audit change.
- Swiss pairing runs in `worker_threads`; the canonical `PairingInput` is hashed and stored in
  `rounds.input_hash`. If the tournament revision changes while the worker runs, the result is
  discarded (`STALE_REVISION`) and nothing is committed.
- Regenerating an existing `DRAFT` replaces matches/games/warnings. Regenerating a
  `PUBLISHED`/`COMPLETED` round requires `confirmDestructive: true`; existing results are
  destroyed, the round returns to `DRAFT`, and a snapshot is taken first.
- Round robin is generated deterministically from TPN with Berger. A participant added after
  round 1 is rejected (`ROUND_ROBIN_LATE_ENTRY`); withdrawals/pauses become forfeits while the
  canonical schedule is preserved. Odd fields use `SCHEDULED_BYE` at 0 points.
- Swiss late entry records `REQUESTED_BYE` at 0 points for every earlier round, inserted without
  deleting history; a paused round records `REQUESTED_BYE` at 0 or 0.5 according to
  `bye_points_mode`.
- Draft pairings are structurally validated: unknown/wrong-type entities, duplicate entities or
  tables, missing opponents, paused entities in normal pairings and incomplete coverage block
  the save. Rematches and colour problems are non-blocking warnings.
- `saveDraftPairings` replaces the draft atomically, marks manual origin, preserves lineups by
  team and re-runs warning analysis. `invertMatch` swaps home/away and all board colours,
  rebuilds the games and rewrites warnings.
- Warnings persisted in `pairing_warnings`: rematch, three consecutive colours, `|color_diff|>2`,
  repeated float direction, repeated pairing bye, engine colour exception, pairing-bye info and
  previous-round-incomplete. They are visible, acknowledgeable and never block publication.
- Team lineups contain exactly `boards_per_team` slots. Active/paused players are filtered for
  the round; missing slots become forfeits. With `enforce_board_order` the selected players are
  sorted by roster order; without it the organiser order is preserved. A whole-match forfeit
  writes a forfeit result to every board, preserves the lineups and recomputes GP/MP.
- Results: individual matches use one game result; team matches require one result per board.
  Cached match/board points are recomputed from source data in the same transaction and compared
  with the stored values; divergence raises `SCORE_CACHE_MISMATCH`/`cacheWarnings`.
- Keyboard entry: `1` = 1–0, `2`/`=` = ½–½, `0` = 0–1, `F` opens a keyboardable forfeit picker;
  arrows move the focused row, focus advances after save, and shortcuts are ignored while typing
  or while a modal is open.
- `COMPLETED` is allowed only when no board is `PENDING`. Reopening returns `COMPLETED` to
  `PUBLISHED`, takes a `RETROACTIVE_CORRECTION` snapshot, and reopens the tournament if it was
  `COMPLETED`.
- Editing a result in a round with any later round takes a snapshot before the save. Standings
  are always rebuilt from source results; later rounds are never regenerated automatically.
- `rounds.input_hash` is compared with a fresh canonical hash. A future round whose stored hash
  differs is flagged `stale` ("abbinamento potenzialmente obsoleto"). Regeneration remains an
  explicit, snapshotted, confirmed operation.
- The `rounds` IPC API is read/write for `ADMIN`; `round:getState` is also available to trusted
  read-only windows. All mutations broadcast `tournament:updated` with scope `ROUNDS` only after
  commit.
- Every round mutation is guarded by the revision read at the start. A concurrent change returns
  `STALE_REVISION` instead of overwriting a newer draft or result set; the renderer reloads the
  current state on error.

### Snapshots and reopening

- Snapshot before round generation/regeneration, mass import, retroactive result correction,
  restore and destructive operations.
- Snapshot uses `db.backup()`, then `quick_check`, then atomic rename in `backups/`.
- Snapshot failure aborts the mutation.
- Reopening a completed round returns it to `PUBLISHED`; all standings recompute.
- Future pairings are not auto-regenerated; mark them stale via `input_hash`.
- Regeneration requires explicit confirmation and a new snapshot.

### Projector and print/PDF (Step 6)

- `projector.html` is a separate movable/fullscreen `BrowserWindow` with read-only preload
  `window.arbiterProjector` (`getSnapshot`, `onTournamentUpdated`, `onProjectorUpdated`).
  Main rejects every mutation and `projector:update`/open/close admin call from a `PROJECTOR`
  sender with `FORBIDDEN`.
- Admin selects projector view (`PAIRINGS`/`STANDINGS`), round, quick filter, display,
  fullscreen, dark/light theme and auto-scroll speed. A null round uses the latest generated
  round; pairings show that round; standings include non-DRAFT rounds up to that round.
- On open/reload/visibility the projector always fetches a full snapshot. On
  `tournament:updated` it compares `tournamentId`/`revision`, ignores stale and
  backup/export events, reloads only mapped scopes, and performs a full reload on
  close/restore/tournament switch. Selection changes are applied atomically with reloaded
  data.
- Projector lists are virtualised without limits; data refresh preserves scroll position and
  only selection changes reset it. Optional rAF auto-scroll pauses on hover/wheel/touch/
  pointer/key interaction and is disabled when `prefers-reduced-motion` is reduce. Local
  Inter/JetBrains Mono fonts, tabular numerals, high-contrast dark/light themes, no editing.
- `userData/projector.json` stores display id, window bounds, fullscreen, view/round/filter,
  theme and auto-scroll settings. Default display prefers a connected secondary display.
- Quick filters: `age = category_reference_year - birth_year`; `UNDER N` selects
  `age <= N`, `OVER N` selects `age >= N`; `FEMALE` is `gender = 'F'`; `ELO_BAND` checks
  Elo (FIDE positive, else FSI; team average for team standings). Missing year data excludes
  Under/Over. Filters never change official ranking: filtered standings keep absolute
  rank/position/tie-breaks plus a sequential filter position. Team standings only allow
  `ALL`/`ELO_BAND`; roster filters always apply to players.
- Pure `src/core/print` builders create immutable A4 models: Lista iscritti (TPN, name,
  title/category, federation, Elo fallback, team/club, age band), Abbinamenti del turno
  (table, White/Black or Casa/Ospite, all boards), Segnapunti (dashed cut-out cards with
  tournament/round/table/participants, signatures, result boxes; no stored result is
  included), Classifica (position, primary score, GP, V/P/S and configured tie-break columns;
  filtered absolute positions) and Tabellone incrociato (individual/team,
  double rounds, colour/round on every encounter, team match + board points, landscape,
  column/row pagination).
- Pagination is computed in pure code and every printed page repeats the header/footer:
  roster/standings 16 rows; pairings weighted to avoid splitting a team match; individual
  score sheets 8 cards per sheet and team card count from board count (>=1); crosstable
  18 columns x 14 rows per page. Print CSS defines `@page` A4 with 10 mm margins,
  `.print-page` fixed sheet size, `page-break` control, `print-color-adjust: exact`, an
  explicit `@media print` block and local fonts.
- `print.html` is loaded in a hidden `PRINT`-role window with a dedicated preload. Main
  captures one consistent DB read, stores the immutable document by webContents id, waits
  for `document.fonts.ready` + two animation frames + `print:ready` diagnostics, rejects
  `PRINT_LAYOUT_OVERFLOW` if any sheet overflows, calls `webContents.printToPDF` (A4,
  background, landscape when needed, CSS page size, tagged/outline) and saves via native
  dialog to a temp file + atomic rename. Print window never observes tournament events.

## 10. IPC and security

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- New windows, navigation, webviews, permissions and downloads are denied.
- Production blocks all HTTP(S)/WebSocket traffic; development allows only the exact Vite
  host.
- Production CSP: `connect-src 'none'`, no objects, frames or forms.
- IPC handlers validate sender identity and role. Mutating channels require `ADMIN`; the
  projector is `PROJECTOR` (read-only); the hidden print window is `PRINT` (only
  `print:getDocument`/`print:ready`). Non-print senders are rejected on print channels and
  print senders on all other trusted channels.
- Every new handler validates its DTO in Main before calling a service, including projector
  update/snapshot/scopes, print filters/requests/overflow diagnostics.
- The renderer never receives `ipcRenderer`, SQL, a database handle or an arbitrary path.
- Files are selected and written through native dialogs in Main. `openRecent` accepts an opaque
  recent id from `userData/preferences.json`, never a path from the renderer. PDF destinations
  come only from the native save dialog.
- `tournament:updated` carries `tournamentId`, `revision`, `scope`, `reason` and optional
  `roundNumber`; it is sent only after commit to every trusted window.
- `projector:updated` carries `{ kind, open, state }` to ADMIN/PROJECTOR windows when admin
  projector preferences or window state change.
- The admin renderer invalidates and re-reads `tournament:getSnapshot` and `preferences:get`;
  the projector reconciles `tournamentId`/`revision` and partially reloads scopes.
- All responses carry a revision where relevant; renderers ignore stale responses.
- Broadcast `tournament:updated` only after commit.
- Preload entries (`index`, `projector`, `print`) are self-contained files with inlined IPC
  channel literals so sandboxed preloads never need local `require()` chunks.

## 11. Step checklist

- [x] **Step 1 — Foundations:** Git/GitHub, electron-vite + React + Tailwind, local fonts,
  better-sqlite3 + rebuild, Vitest, docs and AGENTS.md.
- [x] **Step 2 — Pairing engine:** TPN, Swiss weighted Blossom, Berger, BYE/colour rules,
  team helpers, Vitest.
- [x] **Step 3 — Standings and tie-breaks:** live/final standings, BH-C1, BH, SB, GP, DE,
  WIN, BWG, cascade recalculation, Vitest.
- [x] **Step 4 - Dashboard/roster/import/backup:** tournament CRUD, unlimited players/teams,
  CSV/XLSX import, snapshots and JSON/DB portability.
- [x] **Step 5 — Round manager:** worker Swiss generation, verified snapshots, editable drafts,
  warnings, colour inversion, team lineups, keyboard results, completion/reopening, stale
  detection and standings UI.
- [x] **Step 6 — Projector and PDF:** read-only synchronized second window with virtualised
  high-contrast views/auto-scroll/preferences, native A4 print documents (roster, pairings,
  blank score sheets, filtered standings, landscape crosstable), runtime and PDF tests.
- [x] **Step 7 — Packaging and portfolio:** electron-builder Windows x64 NSIS per-user and
  portable artifacts with local icons and explicit `files`/`asarUnpack`, unpacked native
  binding and worker paths, offline `smoke:packaged` with native Save/Open dialogs, Windows GitHub
  Actions workflow, professional README with local screenshots, MIT LICENSE, fictional
  `examples/demo-tournament.json`, updated docs and verification log.

Only mark a step complete after its verification commands pass.

### Step 1 verification log

- `npm run typecheck` — passed (Main/preload/shared and renderer).
- `npm test` — 2 test files, 11 tests passed.
- `npm run build` — passed.
- `npm run rebuild` — source build unavailable (no Visual Studio); Node-API fallback loaded
  `better-sqlite3` under Electron 45.7.0 with SQLite 3.54.1 and passed.
- `npm run smoke:main` — passed: `foreign_keys=1`, `journal_mode=wal`, `synchronous=2`,
  `busy_timeout=5000`, write/read round trip, temp directory removed.
- Production renderer (CDP) — title, shell text, health IPC, app version `0.1.0`, CSP
  `connect-src 'none'`, local fonts, database state `closed`, `require`/`process`/`Buffer`
  undefined, zero console errors.
- Development renderer (CDP) — loaded from `http://localhost:5173`, dev CSP, health IPC,
  local fonts, zero console errors.

### Step 2 verification log

- `npm run typecheck` — passed with `src/core/**/*.ts` included in the Node project.
- `npm test` - 10 test files, 85 tests passed (unit + fast-check property).
- Matching oracle — brute-force comparison for graphs up to 8 vertices, plus maximum
  cardinality and no-perfect-matching cases.
- Berger golden fixtures — 3/4, 5/6 and 7/8 players, odd-field byes and double cycle.
- Pairing invariants — no rematch, unique coverage, eligible bye, colour legality,
  deterministic permutation behavior.
- `npm run build` — passed (core is pure and not yet bundled into the app).

### Step 3 verification log

- `npm run typecheck` — passed with `src/core/standings/**/*.ts` in the Node project.
- `npm test` — 15 test files, 143 tests passed (unit + fast-check property).
- Numeric BH/BH-C1 fixtures — hand-calculated four-player Swiss, including repeated opponents
  in a double round robin and one-contribution zero handling.
- Virtual opponents — pairing bye, requested bye, scheduled bye and individual forfeit, with
  the participant's own final score in BH/BH-C1/SB.
- SB and EMGSB fixtures — win, draw, loss, opponent match points and own game points, exact
  quarter-point integers.
- DE fixtures — applicable split, not applicable with skipped criterion, subgroup still tied
  and continued to BH, team mini-table using match points.
- GP/WIN/BWG fixtures — forfeit and bye exclusion, Black wins for individuals and teams.
- Team fixtures — odd `boardsPerTeam` (3 and 5), `PAIRING_BYE` at `B / 2` game points,
  board-colour parity and match-level forfeit.
- Scoring fixtures — `3-1-0` game scale, `3-1-0` match scale, requested bye modes.
- Retroactive correction — result and opponent changes recompute score, BH, SB and ranking
  in all later rounds; no cache is reused.
- Ex aequo — identical rows share a rank, display order follows TPN only, swapping TPNs
  changes display position but not rank.
- `npm run build` — passed (standings core is pure and not yet bundled into the app).

### Step 4 verification log

- `npm run typecheck` — passed for Main/preload/shared and renderer.
- `npm test` — 22 test files, 173 tests passed (unit + property + integration).
- `npm run build` — passed; Main bundle includes migrations/services, preload exposes the typed
  bridge and renderer bundles the dashboard/workspace.
- `npm run rebuild:node` — failed because Visual Studio has no VC++ toolset; the shipped
  Node-API prebuild still loaded under Node 22.23.5 and all tests passed.
- `npm run rebuild` — source rebuild unavailable; Node-API prebuild verified under Electron
  45.7.0 / SQLite 3.54.1 (ABI 150). `npm run rebuild:source` remains available after installing
  the C++ workload.
- `npm run smoke:main` — passed: `foreign_keys=1`, `journal_mode=wal`, `synchronous=2`,
  `busy_timeout=5000`, write/read round trip.
- Integration tests — migration/user_version/indexes/constraints/rollback, tournament
  create/settings/status/close/reopen, preferences, player/team CRUD, roster order, average Elo,
  transfer confirmation/snapshot, TPN lock, game-history deletion block, backup/restore/rotation,
  DB and JSON round trips, malformed JSON rejection, CSV/XLSX imports, duplicate strategies and
  invalid-row handling.
- Runtime check — production Electron renderer loaded via CDP: title `ArbiterDesk`, dashboard
  text, typed preload API present, `require`/`process`/`Buffer` undefined, CSP
  `connect-src 'none'`, local fonts, health/preferences/snapshot IPC responses, zero remote
  requests and zero console errors. Development Vite/Electron startup completed without errors.
- Git hygiene — no `.db`, `.db-wal`, `.db-shm`, `backups/`, `out/` or `node_modules/` tracked.

### Step 5 verification log

- `npm run typecheck` — passed for Main/preload/shared and renderer.
- `npm test` — 23 test files, 191 tests passed (unit + property + integration).
- `npm run smoke:rounds` — passed; runs the round-manager integration suite on temporary
  databases.
- `npm run build` — passed; emits `out/main/index.js`,
  `out/main/workers/pairingWorker.js`, the shared Swiss chunk, typed preload and the round
  manager renderer. The built worker was executed directly with a plain `PairingInput` and
  returned a valid structured outcome.
- `npm run rebuild` — source rebuild unavailable; Node-API prebuild verified under Electron
  45.7.0 / SQLite 3.54.1 (ABI 150).
- `npm run smoke:main` — passed: pragmas, WAL, FULL, busy timeout and write/read round trip.
- `npm run dev` — Vite and Electron started without errors; the main build emitted the worker
  entry and the shared Swiss chunk.
- Runtime check — production Electron renderer via CDP opened a seeded tournament through
  `tournament.openRecent`, generated round 1 through the built `pairingWorker`, rendered the
  Turni/Classifica tabs, published the draft and entered a result through the typed `rounds`
  bridge. `window.require`/`process`/`Buffer` were undefined, CSP remained `connect-src
  'none'`, fonts were local, and zero console errors were observed. The offline request filter
  was not changed in this step; Step 4 recorded zero remote requests with the same policy.
- Round integration scenarios — Swiss generate/publish/results/round 2; odd-field pairing bye;
  paused requested bye; late-entry zero byes with a 0.5 requested-bye mode; manual rematch with
  persistent warning/acknowledgement; structural duplicate rejection; reopened round with
  updated standings and stale future round; worker/snapshot/revision failures with no partial
  mutation; destructive regeneration and pending-previous confirmation; individual and team
  colour inversion; Berger schedule/withdrawal/late-entry rejection; reserve-aware lineups for
  B = 1, 4, 7; team board GP/MP updates; match forfeit; published lineup correction with
  snapshot; cached-score divergence detection.
- Git hygiene - no `.db`, `.db-wal`, `.db-shm`, `backups/`, `out/` or `node_modules/` tracked.

### Step 6 verification log

- `npm run typecheck` - passed for Main/preload/shared and renderer.
- `npm test` - 28 test files, 221 tests passed (unit + property + integration). New Step 6
  suites: `printDocuments.test.ts`, `projectorSync.test.ts`, `step6Validation.test.ts`,
  `projectorPrint.test.ts`, `ipcRoleGuard.test.ts`.
- `npm run build` - passed; emits `out/main/index.js`, worker + shared Swiss chunk,
  self-contained `out/preload/{index,projector,print}.js` (no shared preload chunks),
  `out/renderer/{index,projector,print}.html` and bundled local woff2 fonts. Production CSP
  on all three pages keeps `connect-src 'none'`.
- `npm run rebuild` - source rebuild unavailable (no Visual Studio); Node-API prebuild
  verified under Electron 45.7.0 / SQLite 3.54.1 / ABI 150.
- `npm run smoke:main` - passed: pragmas, WAL, FULL, busy timeout and write/read round trip.
- `npm run smoke:rounds` - passed; 18 round-manager integration tests on temporary databases.
- `npm run smoke:step6` - passed:
  - 17 PDF documents generated in the OS temp directory for individual (34 players, long
    names, two rounds, ties/filters) and team (4 teams, B=20) tournaments plus a double
    round-robin crosstable; total 2,313,665 bytes; every file non-empty and starts with
    `%PDF-`;
  - every PDF page count equals its pure model page count, MediaBox is A4 portrait or A4
    landscape (crosstable), embedded font resources are present and inflated content
    streams contain text operators (`Tj`/`TJ`), confirming selectable text;
  - print renderer reported zero overflowing A4 sheets (`PRINT_LAYOUT_OVERFLOW` guard);
  - real built app via CDP: seeded 48-player tournament opened, projector opened and read
    only preload exposed only `getSnapshot`/`onTournamentUpdated`/`onProjectorUpdated`,
    `window.arbiterDesk`/`require`/`process` absent, CSP `connect-src 'none'`, local Inter
    font loaded from `file://` stylesheets, zero remote resources;
  - projector virtualised 12 of 24 pairing rows and 16 of 48 standings rows; Admin result
    change (`1-0` to `0-1` and back) refreshed projector after commit; filtered standings
    showed `Pos. ass.` and filter tags with absolute rank; close projector + result change
    + reopen reloaded a complete fresh snapshot; `userData/projector.json` persisted theme,
    view/round, display id and bounds;
  - projector and admin had zero console/runtime errors; IPC role unit/integration tests
    confirmed Main rejects mutations and projector controls from `PROJECTOR` with `FORBIDDEN`.
- Visual/print structure - checked via A4 MediaBox orientation, exact page count vs pure
  pagination (repeated per-page header/footer), no layout overflow, and DOM/CSS inspection of
  dashed cut-out score cards, blank result spaces, landscape crosstable headers/legend and
  embedded local fonts. Native save-dialog click and physical second-monitor fullscreen
  placement remain manual desktop checks (not automatable in the offline smoke).
- Git hygiene - no test PDFs, harness bundles, `.db`, `backups/`, `out/` or `node_modules/`
  tracked; all generated smoke artifacts removed.

### Step 7 verification log

- `npm run typecheck` - passed for Main/preload/shared and renderer.
- `npm test` - 30 test files, 224 tests passed (unit + property + integration).
  - `npm run test:unit` - 21 files, 175 tests passed.
  - `npm run test:integration` - 9 files, 49 tests passed.
  - New suites: `tests/unit/packagingPaths.test.ts` (unpacked native binding lookup and
    app.asar.unpacked worker rewrite) and `tests/integration/exampleTournament.test.ts`
    (fictional `examples/demo-tournament.json` format, integrity and import with 8 players /
    2 completed rounds).
- `npm run build` - passed; emits Main bundle, worker + Swiss chunk, self-contained
  preloads `index/projector/print`, renderer pages and local fonts.
- `npm run rebuild` / `npm run dist` - source rebuild unavailable (no Visual Studio/C++
  toolset); Node-API prebuild verified under Electron 45.7.0 / SQLite 3.54.1 / ABI 150.
  `npm run dist` (`rebuild` + `build` + `electron-builder --win --publish never`) passed and
  generated, without committing:
  - `release/ArbiterDesk-Setup-0.1.0-x64.exe` - 140,347,976 bytes (NSIS per-user installer,
    unsigned, `perMachine: false`, changeable install dir);
  - `release/ArbiterDesk-Portable-0.1.0-x64.exe` - 126,381,333 bytes (portable, unsigned);
  - `release/ArbiterDesk-Setup-0.1.0-x64.exe.blockmap`,
    `release/builder-debug.yml` (ignored release metadata);
  - `release/win-unpacked/resources/app.asar` (51,740,384 bytes) and
    `app.asar.unpacked/node_modules/better-sqlite3/prebuilds/win32-x64.node`
    (2,021,888 bytes), `app.asar.unpacked/out/main/workers/pairingWorker.js` and
    `app.asar.unpacked/out/main/chunks/swiss-i3ecGDWU.js`; local icons from `resources/`.
- `npm run smoke:main` - passed: pragmas (`foreign_keys=1`, `journal_mode=wal`,
  `synchronous=2`, `busy_timeout=5000`) and write/read round trip.
- `npm run smoke:rounds` - passed; 18 round-manager integration tests on temporary databases.
- `npm run smoke:step6` - passed: 17 PDFs in temp (2,314,755 bytes) with `%PDF-`, exact page
  counts, A4 portrait/landscape MediaBox, embedded fonts and text operators; zero overflow;
  projector runtime sync/security, virtualisation, result propagation, close/reopen snapshot,
  persisted preferences, local fonts and zero renderer errors.
- `npm run smoke:packaged` - passed against `release/win-unpacked/ArbiterDesk.exe` with
  temporary `userData`, `--host-resolver-rules=MAP * ~NOTFOUND` and dead HTTP(S)/ALL proxy
  environment variables:
  - `app:health` reported `packaged: true`, `offline: true`, Electron 45.7.0 and exact unpacked
    paths `...\resources\app.asar.unpacked\node_modules\better-sqlite3\prebuilds\win32-x64.node`
    and `...\resources\app.asar.unpacked\out\main\workers\pairingWorker.js` (both exist);
  - admin renderer and projector loaded only `file://` resources, production CSP
    `connect-src 'none'`, zero HTTP(S)/WebSocket requests, zero console/runtime errors;
    projector preload exposed only the three read-only methods and no admin/Node globals;
  - real native Save/Open dialogs driven via Win32 activation + clipboard/SendKeys while exercising: individual
    Swiss creation, 2 IPC player inserts + 6-player CSV import, rounds 1-2 through the unpacked
    worker (no rematches), results, completion, 8 standings rows with six tie-breaks and exact
    16 half-points, manual backup + `quick_check`, projector filtered standings, five PDF
    exports (roster 49,028 B; pairings 36,556 B; score sheets 76,861 B; standings 56,845 B;
    landscape crosstable 67,108 B; all `%PDF-` and crosstable A4 landscape), JSON export,
    historical round reopen/correction with retroactive snapshot, manual backup restore and
    recomputed standings, close;
  - team tournament `B = 6`, 4 teams x 7 players (reserve), lineup with reserve on board 6 and
    home/away colour parity, full team match inversion (home/away and all 6 boards), board
    results, completion, 4 team standings rows with match points/tie-breaks and team PDF
    (53,350 B);
  - graceful close, restart with same temp userData and reopen from persisted recent list:
    individual restored round/results/standings, team B=6/28 players/completed round, and
    `preferences.json`/`projector.json` persisted; Main logs had no `ERR_FILE_NOT_FOUND`, no
    `NODE_MODULE_VERSION`/ABI mismatch, no module/load failure and no remote HTTP(S) line;
    `release/win-unpacked` contained no `.db/.db-wal/.db-shm`; all temp artifacts cleaned.
- Screenshots - `docs/screenshots/admin-rounds.png` and
  `docs/screenshots/projector-pairings.png` captured from the packaged app using the fictional
  `examples/demo-tournament.json` import.
- Git hygiene - no installers, `release/`, `out/`, PDFs, harnesses, `.db`, WAL/SHM,
  `backups/`, userData/preferences or `node_modules/` tracked; all generated smoke artifacts
  removed. `package-lock.json` updated with `electron-builder@26.18.0` and no secrets/credentials.
- Automated vs manual - automated: unit/property/integration tests, typecheck, build, rebuild
  verification, full dist, smoke:main, smoke:rounds, smoke:step6, smoke:packaged (including
  native Save/Open dialogs). Not automated/remaining manual desktop checks: clicking through the
  NSIS install/uninstall wizard, launching the portable one-file executable on a desktop,
  physical second-monitor fullscreen placement, and human visual inspection of printed PDFs.
  `.github/workflows/ci.yml` was added and local commands verified; its first GitHub-hosted run
  happens after push.

### UX polish log (post-Step 7)

- Scope: presentation only. No changes to `src/core`, SQLite schema/migrations, IPC channels,
  preloads, Main services or domain behaviour; `src/shared/print.ts` only received new label
  strings.
- Added `src/renderer/src/lib/labels.ts` (statuses, BYEs, results, backup reasons, duplicate
  strategies, initial ranking, tie-breaks, warning/error/import wording), `components/feedback.tsx`
  (error alert with technical details, technical rows) and `components/TechnicalInfoModal.tsx`.
- Removed from normal screens: ruleset identifiers, revision numbers, input hashes, engine
  versions, database paths, WAL/`synchronous FULL`/`quick_check` wording, English enums, UUID
  fallbacks, landing-page hero copy, decorative badges and repeated didactic paragraphs.
- Round manager: engine/hash/raw warnings moved to **Info turno**; availability side panel replaced
  by the existing modal; primary action depends on round state; regeneration is secondary;
  forfait control is labelled; confirmations and empty states rewritten in Italian.
- Projector: revision and footer noise removed; empty states refer to the main window; compact
  tie-break headers; filtered rows read "N° nel gruppo" while keeping absolute position.
- PDF: `meta.engineNote` is never rendered; footer is `ArbiterDesk · Stampato il …` plus page
  numbers; titles/legends simplified, duplicate BYE/status labels removed and the repeated
  "taglia" mark dropped.
- Verification (actual results):
  - `npm run typecheck` — passed.
  - `npm test` — 31 files, 232 tests passed (new `tests/unit/uiLabels.test.ts`).
  - `npm run build` — passed.
  - `npm run smoke:main` — passed (pragmas and round trip).
  - `npm run smoke:rounds` — 18 tests passed.
  - `npm run smoke:step6` — passed, including projector sync, virtualisation and PDF exports.
  - `npm run dist` — passed; `release/ArbiterDesk-Setup-0.1.0-x64.exe` 140,348,131 bytes,
    `release/ArbiterDesk-Portable-0.1.0-x64.exe` 126,382,128 bytes (unsigned, not committed).
  - `npm run smoke:packaged` — passed; PDFs: roster 49,104 B, pairings 34,764 B, scoresheets
    75,955 B, standings 54,786 B, crosstable 66,355 B, team pairings 51,942 B.
  - The native Save/Open dialog automation now calls `SwitchToThisWindow` before
    `SetForegroundWindow`, because the test desktop no longer granted foreground activation
    consistently; no security, data or offline assertion was relaxed.
- Screenshots `docs/screenshots/admin-rounds.png` and `docs/screenshots/projector-pairings.png`
  were recaptured from the packaged app after importing `examples/demo-tournament.json`.
- CDP text audit of the packaged Admin and Projector found none of: `CUSTOM_WEIGHTED_SWISS_V1`,
  `SIMPLIFIED_C07_V1`, `rev.`, `input_hash`, UUIDs, `PENDING`, `PAIRING_BYE`, `REQUESTED_BYE`,
  `SCHEDULED_BYE`, `stale`, `worker`, `commit`, `userData`, `quick_check`, `synchronous FULL`,
  `prefers-reduced-motion`, `A4 portrait`, `A4 landscape`.
- Manual checks still recommended: NSIS install/uninstall click-through, portable desktop launch,
  physical second-monitor fullscreen placement and human inspection of printed PDFs.

### Offline user manual — Step 1: content and local search

- Added `src/renderer/src/lib/guide/` with `guideTypes.ts`, `guideContent.ts`,
  `guideSearch.ts` and `index.ts`. No dependencies, IPC, filesystem, Electron, `src/core`
  changes, schema changes or network access.
- Content model: 13 ordered sections (`overview`, `new-tournament`, `players`, `teams`,
  `import`, `settings`, `rounds`, `pairings`, `results`, `standings`, `projector`, `print`,
  `backup`) with title, summary and typed blocks: paragraphs, steps, bullet lists, callouts
  (`when` and `warning`), examples and keyboard key lists for `<kbd>` rendering.
- Italian text uses only real screens, labels and shortcuts: Turni, Iscritti, Importa,
  Modifica abbinamenti, Pubblica abbinamenti, Concludi turno, Proiettore, Stampe e PDF,
  Copie di sicurezza, Attività; `1`/`2`/`=`/`0`/`F`/arrows result entry, `F11`/`Esc`
  projector and the planned `F1` manual shortcut. The guide explicitly states that
  ArbiterDesk is not FIDE Dutch C.04.3 certified and does not fully implement C.07 2026.
- Local search (`searchGuide`, `normalizeGuideText`, `guideSectionText`): deterministic,
  accent/apostrophe/dash-insensitive, AND semantics over all query tokens, title weighting,
  ordered by relevance then manual index, safe excerpt extraction, empty query returns an
  empty list. No fuzzy service, no network.
- Added `tests/unit/userGuide.test.ts`: 13 unique ordered ids, complete index/title/summary
  parity, no empty section/block/list/key text, paragraph plus both callout tones in every
  section, every block type supported, real shortcut badges, UUID/TODO checks, search
  normalization, title/body matches, multi-token AND, title ranking, excerpts and no-match.
- Verification (actual results):
  - `npm run typecheck` — passed.
  - `npm test` — 35 files, 261 tests passed (previous 34 files / 249 tests).
  - `npm run build` — passed.
- Still pending for the manual: `UserGuide` modal component with side index and search
  (Step 2), full texts/UX refinement (Step 3), `npm run dist` + packaged smoke including
  manual access (Step 4).

### Offline user manual — Step 2: integrated modal and F1 entry point

- Added `src/renderer/src/components/UserGuide.tsx` using only existing UI primitives (`Modal`
  wide, `Panel`, `Button`, `Badge`, `Field`, `Input`, `EmptyState`, `SectionTitle`) and local
  Inter/JetBrains Mono styling; no new dependencies, network, IPC or Electron imports. No
  changes to `src/core`, SQLite schema/migrations, IPC contracts, preload, projector or print
  renderers.
- Modal features: clickable 13-section sidebar index with `aria-current`, instant local search
  input wired to `searchGuide`, result cards with title-match badge and excerpt, `Nessun
  risultato` empty state, selected-section view with numbered steps, bullets, `<kbd>` keyboard
  badges (including `1`/`2`/`=`/`0`/`F`/arrows, `Invio`/`Esc`, `F11`/`Esc`, `F1`/`Esc`),
  “Quando usarlo”/“Attenzione” callouts, examples and **Torna all’indice completo** which clears
  the search and returns to the 13 card index. Contextual opening is supported through the
  optional `sectionId` prop; `Esc` closes through the existing `Modal`.
- Search results now take precedence while a query is present (typing while a section is open
  shows matches; clearing the query returns to the previously selected section).
- Integrated `App.tsx`: persistent header **Manuale utente** button (book icon, visible label,
  `aria-label="Manuale utente"`, `title="Manuale utente (F1)"`) next to **Info tecniche**, plus
  a global `F1` listener that opens/closes the manual, is ignored in `input`/`select`/
  `textarea`/contenteditable and while another `[role="dialog"]` modal is open. No changes to
  `ProjectorApp` or `PrintApp`.
- Added the `Invio`/`Esc` keyboard block to the *Iscritti e inserimento rapido* guide content
  (matching the existing quick-entry flow) and updated the F1 description; `userGuide.test.ts`
  now also guards `Invio` and its search result.
- Runtime CDP check on the built app with temporary `userData` passed: header button label,
  book icon, `aria-label`/tooltip, no remote resources, click opens the `Manuale utente`
  dialog, 13 index entries, section navigation with `aria-current`, callouts, `<kbd>` badges,
  live search (`Buchholz` finds standings, unknown term shows `Nessun risultato`), **Torna
  all’indice completo** clears search and restores the 13-card index, `F1` ignored while typing
  in the search input, `F1` closes when focus is outside an input, `F1` opens from the page,
  `Esc` closes, `F1` ignored while **Info tecniche** is open, zero renderer console/runtime
  errors and no `ERR_FILE_NOT_FOUND` in Electron logs.
- Verification (actual results):
  - `npm run typecheck` — passed.
  - `npm test` — 35 files, 261 tests passed (count unchanged; updated content assertions).
  - `npm run build` — passed.
- Still pending for the manual: full texts/UX refinement (Step 3), `npm run dist` + packaged
  smoke including manual access (Step 4).

### Offline user manual — Step 3: complete contents and UX refinement

- Restructured `GUIDE_SECTION_IDS` to the 13 requested topics in order: `welcome`,
  `first-start`, `settings`, `players-teams`, `rounds`, `pairings`, `results`, `reopen`,
  `standings`, `projector`, `print`, `security`, `faq`. Search expects these ids and the model
  stays plain data with no Electron, IPC, filesystem or network imports.
- Rewrote `guideContent.ts` with complete practical Italian texts using only real labels from
  the current UI: dashboard (`Nuovo torneo`, `Apri torneo…`, `Importa torneo…`, `Duplica`,
  `Rimuovi dai recenti`, `Importa da JSON`, `Info tecniche`), workspace tabs (`Turni`,
  `Classifica`, `Iscritti`, `Squadre`, `Importa`, `Copie di sicurezza`, `Attività`,
  `Impostazioni`), tournament bar (`Attiva torneo`, `Concludi torneo`, `Riapri torneo`,
  `Proiettore`, `Stampe e PDF`, `Chiudi`), settings form, players/teams/lineup/forfeit labels,
  import wizard, round manager (`Genera turno`, `Pubblica abbinamenti`, `Concludi turno`,
  `Riapri turno`, `Modifica abbinamenti`, `Prendi visione`, `Info turno`, availability and
  lineups), keyboard result entry (`1`/`2`/`=`/`0`/`F`, arrows, forfeit picker), reopening and
  `Da verificare`, standings and all seven tie-breaks plus quick filters, projector controls,
  PDF documents and filters, backups/restore/delete/export/JSON/audit, and an FAQ.
- Every section keeps a paragraph, both `Quando usarlo` and `Attenzione` callouts, a concrete
  example, and includes steps/bullets/key blocks where relevant. The manual states explicitly
  that ArbiterDesk is not FIDE Dutch C.04.3 certified and does not fully implement FIDE C.07
  2026; no positive certification or full-compliance claim exists.
- Added to `tests/unit/userGuide.test.ts`: requested ordered topic list, 37 real UI labels
  checked against the combined guide text, offline/security/backup assertions, sentence-level
  guard allowing only negated certification/compliance statements, and search expectations for
  the new ids (`copia di sicurezza` → `security`, `Invio` → `players-teams`, `attivita` →
  `security`, `FAQ` → `faq`, `Riapri turno` → `reopen`).
- `UserGuide.tsx` already met the requested UX (sidebar index with `aria-current`, instant
  local search, `<kbd>` badges, `Torna all’indice completo`); no component changes were needed.
  No changes to `src/core`, schema/migrations, IPC/preload, projector or print flows.
- Verification (actual results):
  - `npm run typecheck` — passed.
  - `npm test` — 35 files, 265 tests passed (new content/label/security/certification tests).
  - `npm run build` — passed.
- Still pending for the manual: `npm run dist` + packaged smoke including manual access
  (Step 4).

### Offline user manual — Step 4: packaged verification

- Extended `scripts/smoke-packaged.mjs` with `verifyGuideUi` on the freshly launched packaged
  `release/win-unpacked/ArbiterDesk.exe` (no app code changes in this step). It checks the
  persistent header **Manuale utente** button (`aria-label`, visible label, tooltip `Manuale
  utente (F1)`), opens the guide and verifies the 13-section ordered sidebar and 13-card index
  with the section count, section badge `Sezione 7 di 13`, both `Quando usarlo`/`Attenzione`
  callouts, an example, `<kbd>` badges `1`/`2`/`=`/`0`/`F`/`↑`/`↓`, no raw identifiers, live
  search `Buchholz` finding and opening **Classifiche e spareggi** while clearing the query,
  **Torna all’indice completo** restoring the 13-card index, unknown-term **Nessun risultato**,
  `F1` ignored while typing in the search field, `F1` closing and reopening the guide from the
  page, `Esc` closing it, and zero new console/runtime errors. Existing offline, CSP, native
  dialog, CRUD UI, PDF, projector, restart and audit checks are unchanged and still pass.
- No changes to `src/core`, schema/migrations, IPC/preload, projector or print flows. The
  script change and logs are committed; `release/` artifacts stay untracked/ignored.
- Verification (actual results):
  - `npm run typecheck` — passed.
  - `npm test` — 35 files, 265 tests passed.
  - `npm run build` — passed.
  - `npm run dist` — passed via the verified Node-API prebuild fallback:
    `release/ArbiterDesk-Setup-0.1.0-x64.exe` 140,368,044 bytes,
    `release/ArbiterDesk-Portable-0.1.0-x64.exe` 126,406,128 bytes (unsigned, untracked).
  - `npm run smoke:packaged` — passed end to end: all existing offline/CSP/role/PDF/restart/CRUD
    checks plus `verifyGuideUi`; PDFs: roster 49,167 B, pairings 34,702 B, scoresheets 75,890 B,
    standings 54,725 B, crosstable 66,304 B, team pairings 52,115 B; Main logs clean, zero remote
    HTTP(S) requests, zero renderer console/runtime errors, all temp artifacts removed.
- Still pending for the project: manual desktop checks (NSIS install/uninstall click-through,
  portable one-file launch, physical second-monitor fullscreen, human PDF inspection) and
  observing `.github/workflows/ci.yml` on a hosted runner after push.

### CRUD audit — Step 1: recent tournament removal

- Added `PreferencesService.removeRecent(recentId)` (atomic rewrite of `preferences.json`,
  removes only the selected entry, preserves other entries and last directories, no-op with
  `{ removed: false }` for an unknown id) and shared `RemoveRecentResult`.
- Added ADMIN-only IPC channel `preferences:removeRecent` with `validateId` and typed
  `preferences.removeRecent(recentId)` in the preload bridge. No tournament file is opened,
  renamed or deleted.
- Home dashboard: discrete **Rimuovi dai recenti** action (also available for missing files)
  with confirmation “Rimuovere il torneo dai recenti? Il file non viene eliminato.”; preferences
  and list refresh after success.
- Tests added in `tests/integration/preferences.test.ts` (single-entry removal, preserved list
  and directories, file still present, unknown id no-op, missing file removal) and
  `tests/integration/ipcRoleGuard.test.ts` (PROJECTOR/untrusted `FORBIDDEN`, ADMIN route).
- Verification (actual): `npm run typecheck` passed; `npm test` passed with 32 files / 235 tests;
  `npm run build` passed. `docs/ipc.md`, `docs/testing.md`, `README.md` and `AGENTS.md` updated.
- Still pending from the CRUD plan: backup deletion, activity log, full draft pairing editor,
  end-to-end packaged smoke for those flows.

### CRUD audit — Step 2: safe backup deletion

- Added `deleteBackupFile` in `backupService.ts`: it resolves the target through
  `resolveBackupPath` (strict `arbiterdesk-*.db` name, backups-directory containment, existing
  regular file), refuses the active database, unlinks only the selected backup and removes only
  its own `-wal`/`-shm` sidecars. Invalid names return `INVALID_BACKUP_NAME`; missing files
  return `BACKUP_NOT_FOUND`.
- Added `TournamentService.deleteBackup(fileName)` returning typed `DeleteBackupResult`. It
  requires an open tournament, performs deletion inside a serialised session read, and emits
  `tournament:updated` with scope `BACKUP` and reason `BACKUP_DELETED` only after the deletion
  succeeds. It does not change the active database or increment its revision.
- Added ADMIN-only `backup:delete` channel (with `validateFileName`) and typed
  `backups.delete(fileName)` in the preload bridge.
- Backups panel: **Elimina** next to **Ripristina**, confirmation “Eliminare questa copia? Il
  torneo attuale non cambia.”, disabled controls while busy, list reload and short Italian
  notices. Added friendly Italian errors for `BACKUP_NOT_FOUND` / `INVALID_BACKUP_NAME`.
- Tests: `backupPortability.test.ts` covers deletion of one temporary backup, preservation of
  the open database (reopened and verified after deletion), remaining backups, sidecar removal,
  directory traversal/foreign-name/missing-file rejection without side effects, and no broadcast
  on failure; `ipcRoleGuard.test.ts` rejects `PROJECTOR`/untrusted callers with `FORBIDDEN` and
  verifies the ADMIN route reaches `NO_TOURNAMENT` when no tournament is open;
  `uiLabels.test.ts` covers the new Italian error labels.
- Verification (actual): `npm run typecheck` passed; `npm test` passed with 32 files / 237
  tests; `npm run build` passed; `npm run smoke:main` passed (pragmas and round trip);
  `npm run smoke:rounds` passed (18 tests). `docs/ipc.md`, `docs/rules.md`, `docs/testing.md`
  and `AGENTS.md` updated.
- Still pending from the CRUD plan: activity log, full draft pairing editor, end-to-end
  packaged smoke for those flows.

### CRUD audit — Step 3: tournament activity log

- Extended `auditRepository.ts` with `countAuditEntries` and `listAuditEntries`: prepared-statement
  reads filtered by `tournament_id`, ordered by `revision DESC, id DESC`, paginated with
  `LIMIT/OFFSET`, and safe `payload_json` parsing (malformed JSON becomes `null`).
- Added shared contracts `AuditListRequest` (optional `offset`/`limit`),
  `AuditEntryView` (`id`, `revision`, `action`, `entityType`, `entityId`, `payload`,
  `createdAt`) and `AuditListResult` (`entries`, `total`, `offset`, `limit`, `revision`);
  default page size `50`, validated maximum `200` per page without hiding data (all pages
  remain reachable by offset).
- Added `TournamentService.listAudit(request)` backed by a serialised `session.read`, with
  `AuditListRequest` validation (`offset >= 0`, integer `limit 1..200`) and `NO_TOURNAMENT`
  when no tournament is open. Reading does not increment the tournament revision, append audit
  rows or broadcast `tournament:updated`.
- Added ADMIN-only IPC channel `audit:list`, `validateAuditListRequest`, and typed
  `audit.list(request)` in the self-contained preload bridge.
- Added the **Attività** workspace tab (`AuditPanel.tsx`): date/time, revision, natural Italian
  action labels for every emitted audit action, resolved player/team/round/match/game entities
  from snapshot data, neutral fallback labels, previous/next pagination with range and total,
  loading/empty/error states, and technical `<details>` containing entry id, entity id, raw
  action/type and payload only. No edit or delete controls.
- Tests added: `tests/integration/activityAudit.test.ts` (descending order, total/offset/limit,
  default page 50, parsed payloads, malformed payload fallback, no writes/revision/audit/broadcast,
  pagination validation and open-tournament requirement), `tests/unit/ipcValidation.test.ts`
  (audit pagination DTO), `tests/integration/ipcRoleGuard.test.ts` (PROJECTOR/untrusted
  `FORBIDDEN`, ADMIN route and invalid DTO), `tests/unit/uiLabels.test.ts` (all 33 emitted
  actions translated, neutral fallback, entity name resolution without UUIDs).
- Verification (actual): `npm run typecheck` passed; `npm test` passed with 33 files / 243
  tests; `npm run build` passed; `npm run smoke:main` passed (pragmas and round trip);
  `npm run smoke:rounds` passed (18 tests). `docs/ipc.md`, `docs/architecture.md`,
  `docs/rules.md`, `docs/testing.md`, `README.md` and `AGENTS.md` updated.
- Still pending from the CRUD plan: full draft pairing editor and end-to-end packaged smoke
  for these flows.

### CRUD audit — Step 4: full draft pairing editor

- Added the pure renderer helper `src/renderer/src/lib/draftPairings.ts` with
  `DraftPairingRow`, `normalizeDraftRows`, `draftRowsFromMatches`,
  `updateDraftRowSelection`, `validateDraftRows`, `eligibleDraftParticipants` and
  `draftParticipantLabel`. It preserves table numbers and bye types, never adds/removes tables
  or converts match/bye rows, sorts by table deterministically, formats options as
  `TPN · name` and never exposes UUIDs.
- Local validation blocks, with Italian messages: missing match selection, missing bye
  participant, self-pairing, duplicate participant across tables and duplicate between match
  and bye. Rematches and colour issues are intentionally not local blockers; they remain
  warnings produced after saving.
- Eligible options include active, non-withdrawn participants with `entryRound <= roundNumber`
  and not paused for that round. A `REQUESTED_BYE` row is the required exception: only
  participants paused for that round are offered because the backend rejects any other shape.
- Added **Modifica abbinamenti** to the Round Manager header, visible only for a `DRAFT` round
  in an `ACTIVE` tournament. `PairingEditorModal` edits the entire draft locally (normal matches:
  Bianco/Casa and Nero/Ospite selects; bye rows: one participant select), keeps local changes on
  error, blocks modal closing while submitting, and submits every row via the existing
  `rounds.savePairings` channel. On success it closes, refreshes and reloads the round
  (warnings/standings updated); on failure it keeps edits and shows the Italian message.
- Existing drag-and-drop table swaps, match colour inversion, lineups, snapshots, revision
  guard, audit and service logic are unchanged; no new IPC channel or `src/core` change.
- Tests added in `tests/unit/draftPairings.test.ts`: preserved untouched rows, immutable table
  number/bye type, single-sided bye normalization, missing selections, missing bye participant,
  self-pairing, duplicates across tables, duplicate match/bye in both orders, valid two-table
  swap, eligibility filtering (active/withdrawn/paused/entry round), requested-bye paused
  options and UUID-free `TPN · name` labels.
- Verification (actual): `npm run typecheck` passed; `npm test` passed with 34 files / 249
  tests; `npm run build` passed; `npm run smoke:main` passed (pragmas and round trip);
  `npm run smoke:rounds` passed (18 tests). `docs/rules.md`, `docs/architecture.md`,
  `docs/testing.md`, `README.md` and `AGENTS.md` updated.
- End-to-end packaged UI verification remains required for the new CRUD flows and is tracked
  as the final Step 5 verification task.

### CRUD and audit completion (final verification)

- Added real packaged-UI checks to `scripts/smoke-packaged.mjs` without removing or weakening any
  existing assertion:
  - **Copie di sicurezza**: after the existing manual backup, creates an extra copy via **Crea
    copia di sicurezza**, verifies the new `.db` on disk, deletes only that row via **Elimina**
    (real CDP `Page.javascriptDialogOpening` acceptance of `Eliminare questa copia? Il torneo
    attuale non cambia.`), and verifies the file/sidecars are gone, every previously listed
    backup still exists, `backups.list` matches, and the open tournament still has completed
    round 2 with 16 half-points.
  - **Attività (individual)**: opens the tab through UI, verifies all 20 recorded operations
    after restore on one page (newest `Torneo ripristinato da una copia` first, then Italian
    labels including `Torneo creato`, `Giocatore aggiunto`, `Importazione degli iscritti
    completata`, `Stato del torneo aggiornato`, `Turno generato`, `Turno pubblicato`, `Risultato
    inserito`, `Turno concluso`), Italian `Revisione` badges, no raw UUID/action code/JSON in
    the main view; expands `Dettagli tecnici` to prove raw IDs/codes/payload exist only inside
    the details element and confirms pagination/read leaves total and revision unchanged.
  - **Modifica abbinamenti (team DRAFT)**: waits for `Turno 1 · Bozza` with enabled **Modifica
    abbinamenti**, opens the modal (4 selects, all options `TPN · name` for the four teams, no
    UUIDs), swaps the two home teams between tables via the real selects, saves through **Salva
    abbinamenti**, verifies persisted pairings plus `origin = MANUAL`/`isManual = true` on all
    matches. Reopens from the persisted manual draft, sets a duplicate participant, saves and
    verifies the modal stays open with `Tavolo 2: il partecipante compare già al tavolo 1.`
    while revision/matches/audit are unchanged; cancels, reopens, restores the original
    pairings via UI while manual origin remains recorded. This precedes and preserves all
    existing lineup/inversion/publish/result checks.
  - **Attività (team pagination)**: opens the tab, verifies 53 audit entries with 50 on page 1
    (Italian labels including `Abbinamenti aggiornati`, `Formazione salvata`, `Colori
    dell’incontro invertiti`, `Risultato di scacchiera inserito`), clicks **Successiva** to the
    3 oldest rows on page 2 (including `Torneo creato`), verifies buttons/disabled states and
    clicks **Precedente** back to page 1; total/revision unchanged.
  - **Rimuovi dai recenti**: after the existing restart persistence assertions, closes the team
    tournament, waits for the dashboard recent list, clicks **Rimuovi dai recenti** on the team
    row (confirmation `Rimuovere il torneo dai recenti? Il file non viene eliminato.`), verifies
    UI/`preferences.json` drop only that entry while the individual entry stays, and `squadre.db`
    still exists and passes `quick_check` with 28 players; renderer errors remain zero.
- Actual command results (this execution):
  - `npm run typecheck` — passed.
  - `npm test` — passed: **34 files, 249 tests**.
  - `npm run build` — passed (Main/worker/Swiss chunk, self-contained preloads, renderer pages
    and local fonts).
  - `npm run smoke:main` — passed (pragmas, WAL/FULL/busy timeout and round trip).
  - `npm run smoke:rounds` — passed: **18 tests**.
  - `npm run smoke:step6` — passed: 17 PDFs (2,273,438 bytes), projector runtime/sync/security.
  - `npm run dist` — passed via verified Node-API prebuild fallback (no Visual Studio):
    `release/ArbiterDesk-Setup-0.1.0-x64.exe` **140,350,844 bytes**,
    `release/ArbiterDesk-Portable-0.1.0-x64.exe` **126,385,600 bytes** (unsigned, untracked).
  - `npm run smoke:packaged` — passed against `release/win-unpacked/ArbiterDesk.exe`: all
    existing offline/CSP/role/PDF/restart checks plus the new UI flows above; PDFs: roster
    48,872 B, pairings 34,415 B, scoresheets 75,604 B, standings 54,433 B, crosstable 66,012 B,
    team-pairings 52,139 B; zero console/runtime errors; zero remote requests; main logs clean;
    all temp artifacts removed.
- Screenshots recaptured from the new packaged build importing `examples/demo-tournament.json`
  with a temporary Node/PowerShell harness outside the repository (removed afterwards):
  `docs/screenshots/admin-rounds.png` (1440×1000, current UI with **Attività** tab and Italian
  labels) and `docs/screenshots/projector-pairings.png` (1440×900, dark pairings round 2).
  No raw rulesets/hashes/IDs/paths were visible in either screenshot text audit.
- Documentation updated: `AGENTS.md`, `README.md`, `docs/ipc.md`, `docs/architecture.md`,
  `docs/rules.md`, `docs/testing.md`. No changes to `src/core/`, schema/migrations, IPC
  contracts or dependencies.
- Remaining manual desktop checks (not automated): NSIS install/uninstall click-through,
  launching the portable one-file executable on a desktop, physical second-monitor fullscreen
  placement, human visual inspection of printed PDFs. GitHub Actions workflow still awaits
  observation on a hosted runner after push.

## 12. Build workflow (every step 2-7)

1. Read `AGENTS.md` and the relevant docs.
2. Check `git status`; never overwrite uncommitted user work.
3. Implement only the current step.
4. Run `npm run typecheck`, `npm test`, `npm run build`; add step-specific checks.
5. Update `AGENTS.md`, docs and checklist.
6. Inspect `git diff`/`git status`; exclude DBs, backups and build artifacts.
7. Commit with Conventional Commits and push to `origin main`.
8. Report actual command results; never claim a failed or skipped check as passed.

## 13. Known issues / limitations (Step 7)

- Packaging is implemented (electron-builder Windows x64 NSIS per-user + portable), but
  artifacts are unsigned and code signing is not configured; Windows SmartScreen may warn.
  There is no auto-updater and release publication is disabled (`publish: null`,
  `--publish never`). Installers/portable/`release/` are generated locally and git-ignored.
- Native save/open dialogs are covered automatically in `smoke:packaged` via Win32 activation
  with clipboard/SendKeys on Windows; clicking through the NSIS install/uninstall
  wizard, launching the portable one-file executable on a desktop and physical
  multi-monitor fullscreen placement remain manual desktop checks. Human visual inspection of
  printed PDFs is also recommended (automated checks cover A4/page count/fonts/text/overflow).
- `npm run smoke:packaged` targets `release/win-unpacked/ArbiterDesk.exe` (the packaged app
  produced by `npm run dist`/`electron-builder --dir`), not an installed copy; it uses a
  temporary `userData`, temp databases/PDFs/JSON/backups and cleans everything afterwards. It
  now also drives the CRUD UI flows (**Copie di sicurezza** delete, **Attività** with
  pagination/technical details, **Modifica abbinamenti** swap/invalid-duplicate/restore,
  dashboard **Rimuovi dai recenti**) through CDP with real JS confirmations and Italian UI
  labels. Native Win32 dialog activation can occasionally need a retry on an unattended
  desktop; the final run passed end to end.
- Electron-builder adds development advisories (`13 vulnerabilities (11 moderate, 2 high)` in
  the current npm tree); the production advisory remains `xlsx@0.18.5` (see below). No secrets
  or credentials are stored in the repository; CI uses read-only permissions and no publish.
- The projector recomputes its selected read model in Main on each reload (no persistent
  read-model cache) and virtualises by estimated row height; very tall 20-board team matches
  reserve height per board.
- Projector auto-scroll loops to top after a short bottom pause and is intentionally disabled
  under `prefers-reduced-motion: reduce` (footer explains this).
- Print pages use explicit pure pagination; the print renderer refuses export with
  `PRINT_LAYOUT_OVERFLOW` instead of clipping. Generated PDFs are tagged Chromium PDFs with
  embedded local fonts; PDF/A archival compliance is not claimed.
- Quick-filter semantics are custom and explicit: `UNDER N` is `age <= N`, `OVER N` is
  `age >= N`, with `age = category_reference_year - birth_year`; team standings support only
  `ALL`/`ELO_BAND`. They are not a FIDE category eligibility engine.
- `npm run smoke:step6` writes PDFs/harness bundles only under the OS temp directory and
  ignored `out/`, then deletes them; no PDFs are tracked in git.
- Visual Studio/C++ build tools are absent on the current development machine, so
  `npm run rebuild` uses the verified Node-API prebuild fallback. `npm run rebuild:node` also
  fails to compile from source; the Node-API prebuild still loads in Node-hosted tests.
  `npm run rebuild:source` remains available after installing the toolchain.
- `npm audit` reports one high-severity production advisory for `xlsx@0.18.5` (prototype
  pollution and ReDoS, no npm fix available) and a development advisory through
  `@electron/rebuild`/`node-gyp`/`tar`. XLSX parsing is local, formula/macro/VBA execution is
  disabled and only files explicitly chosen by the organiser are read; the dependency remains
  a declared risk until SheetJS publishes a fixed npm release.
- Health IPC reports the database as `closed` until a tournament is created or opened.
- `npm run smoke:main` creates and deletes a database under the OS temp directory;
  `npm run smoke:rounds` runs the round-manager integration flow on temporary databases;
  `npm run smoke:step6` builds temporary harnesses in `out/`, generates PDFs and projector
  runtime checks in temp directories, and removes all generated files; `npm run smoke:packaged`
  launches `release/win-unpacked/ArbiterDesk.exe` with temp userData, temp databases, backups,
  PDFs, JSON and native dialogs, then removes all generated files.
- `npm run dist` outputs `release/ArbiterDesk-Setup-0.1.0-x64.exe` and
  `release/ArbiterDesk-Portable-0.1.0-x64.exe`; these are intentionally unsigned, not
  published automatically and never tracked in Git. GitHub Actions CI is defined in
  `.github/workflows/ci.yml` with Windows verify and packaging-artifact jobs and read-only
  token permissions.
- Player/team/round tables render inside scroll containers but are not windowed; very large
  fields rely on the browser's table rendering until a virtual list is added later.
- Import duplicate detection uses FIDE id when present, otherwise normalized last/first name
  plus birth year. Ambiguous duplicates should be resolved before import.
- `xlsx` reads only the first worksheet and only cached values; no formulas or macros run.
- `CUSTOM_WEIGHTED_SWISS_V1` is not FIDE Dutch C.04.3. S1/S2, floater and colour quality are
  weighted criteria, not a full bracket-by-bracket Dutch search.
- Weighted Blossom is O(n³) worst-case. Swiss pairing runs in a worker thread, but very large
  fields still take time and the worker has a 60-second guard.
- Pairing costs are safe integers; extremely large fields return `COST_OVERFLOW` rather than
  saturating or using floating point.
- `edmonds-blossom` is an old but isolated MIT dependency; `matching.ts` validates its output
  and the tests compare it against a brute-force oracle.
- Last-round colour exceptions are enabled by default; set
  `allowLastRoundColorExceptions: false` to forbid them.
- `SIMPLIFIED_C07_V1` implements the requested criteria (BH-C1, BH, SB, GP, DE, WIN and BWG),
  not the complete FIDE C.07 2026 regulation. Its `WIN` is not the FIDE 2026 `WIN` definition.
- Individual SB and team EMGSB are stored in exact `_x4` quarter-points because two
  half-point factors can produce a quarter point. Primaries and all other scores remain `_x2`.
- A team match with any pending board awards no match points; its completed game points are
  still included in `GP`.
- Team board colours, `WIN` and `BWG` rely on the home/away board-parity rule from Step 2.
- `DE` requires a completed over-the-board encounter for every pair in the tied group; byes,
  virtual opponents and pending encounters make it non-applicable.
- Late-entry requested byes use an explicit `requestedByePointsX2 = 0` override in the
  standings contract so a configured 0.5 requested-bye mode cannot award points to a late
  entrant.
- In a round robin, `total_rounds` is advisory: the Berger schedule length is authoritative.
  The UI uses the schedule length for the suggested round but the stored setting is not
  rewritten. A participant added after round 1 is rejected rather than pretending to preserve
  the canonical schedule.
- Round-robin pauses/withdrawals become forfeits because the schedule must be preserved; a
  Swiss pause records a requested bye instead.
- Every result correction in a round that has a later round takes a `RETROACTIVE_CORRECTION`
  snapshot. This is safe but can create several snapshots during a correction session.
- Round completion does not automatically complete the tournament. The existing tournament
  status command remains the explicit action; reopening a completed round reopens the
  tournament if needed.
- The pairing worker is emitted as `out/main/workers/pairingWorker.js` plus a shared chunk.
  `electron-builder.yml` unpacks these files plus `better-sqlite3`/`*.node`/`edmonds-blossom`
  under `resources/app.asar.unpacked`; `pairingRunner.resolveWorkerFile` redirects the worker
  path to the unpacked tree and `connection.ts` passes the unpacked Node-API prebuild as
  `nativeBinding`. Projector/print HTML and self-contained preloads are included in the
  packaged asar renderer/preload output and verified by `smoke:packaged`.
- `round:getState`/`projector:getSnapshot` recompute standings and canonical hashes on demand.
  They are deterministic but O(rounds²) for stale detection; very large tournaments may need a
  cached read model.
- The admin tables are not virtualised; projector lists are virtualised. Native Save/Open
  dialogs are automated in the packaged smoke with Win32 activation/clipboard, while physical
  second-screen placement and NSIS/portable end-user desktop clicks remain manual. Services,
  IPC role guards, built/packaged renderer, PDF output, projector runtime sync, backups,
  restores and restart persistence are automated.

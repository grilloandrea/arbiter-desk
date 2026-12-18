# Testing Strategy

## 1. Layers

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | Pure shared utilities, pairing, standings, tie-breaks |
| Property | Vitest + fast-check (Steps 2–3) | Matching/standings invariants, determinism, colour constraints |
| Integration | Vitest + temporary SQLite files | Repositories, migrations, rollback, backups, import/export |
| Native smoke | Electron as Node | `better-sqlite3` ABI, pragmas, file persistence |
| UI/manual | Electron | Window launch, IPC health check, projector, PDF |
| Packaged smoke | Packaged Windows app (Step 7) | Offline startup, native/worker unpacking, persistence, export, restore, projector |

Step 1 implements the first layer plus the native and manual UI smoke checks. Step 2 adds
pure unit and property tests for the pairing engine. Step 3 adds pure unit and property tests
for standings and tie-breaks. Step 4 adds integration tests on temporary SQLite files plus the
typed IPC validation and sender-role checks. UI/projector checks remain manual or CDP-assisted.

## 2. Commands

```bash
npm run typecheck        # strict TypeScript, Main/preload/shared and renderer
npm test                 # Vitest run (unit + property + integration)
npm run test:unit        # unit + property tests only
npm run test:integration # integration tests on temporary SQLite files
npm run test:watch       # Vitest watch mode
npm run build            # electron-vite production bundles
npm run rebuild          # best-effort source rebuild + verified N-API fallback
npm run rebuild:source   # force @electron/rebuild (requires C++ build tools)
npm run rebuild:node     # rebuild better-sqlite3 for the local Node ABI
npm run dist             # rebuild + build + electron-builder NSIS/portable (--publish never)
npm run smoke:main       # Electron-ABI SQLite smoke test in the OS temp dir
npm run smoke:rounds     # round-manager integration flow
npm run smoke:step6      # projector runtime + all PDF exports (build first)
npm run smoke:packaged   # offline smoke against release/win-unpacked/ArbiterDesk.exe
```

## 3. Native module ABI

`better-sqlite3` is a native module. Historically it had to be rebuilt for Electron's
Node ABI. Version 13 ships Node-API prebuilds, which are ABI-stable across Node and Electron.
The project supports both paths:

- `npm run rebuild` attempts a source build through `@electron/rebuild`.
- If the machine lacks Visual Studio/C++ build tools, it verifies the shipped Node-API
  prebuild by loading `better-sqlite3` inside the Electron binary.
- If that verification succeeds, the command exits successfully and explains that the
  prebuild is already compatible.
- `npm run rebuild:source` forces a source rebuild and fails if the toolchain is missing.
- `npm run rebuild:node` rebuilds for the system Node runtime.

The standard application flow is:

1. `npm ci`
2. `npm run rebuild` — source rebuild when possible, otherwise verified N-API prebuild.
3. `npm run dev` or `npm run build && npm start`.
4. `npm run dist` — runs `npm run rebuild` again, builds, then runs
   `electron-builder --win --publish never` with `npmRebuild: false` so electron-builder does
   not replace the verified module. The packaged app explicitly loads the Node-API prebuild
   from `resources/app.asar.unpacked/node_modules/better-sqlite3/prebuilds/<platform>-<arch>.node`
   as `nativeBinding`; `app:health` reports that path for `smoke:packaged` to verify.
5. `npm run smoke:packaged` — launches the packaged app in offline conditions and proves the
   unpacked module and worker load and persist data across restart.

When to run which rebuild:

- `npm run rebuild:node` — only after a source build was made for the system Node ABI and
  Node-hosted tests/tools must open SQLite from Node (the shipped Node-API prebuild is already
  ABI-stable, so this is normally unnecessary on this machine).
- `npm run rebuild` — before launching Electron or running `npm run dist`; attempts
  `@electron/rebuild` and otherwise verifies the prebuild under Electron.
- `npm run rebuild:source` — on a machine with Visual Studio Build Tools/C++ workload to force
  a source build for Electron.

If a Node-hosted integration test needs to open a database directly after a source rebuild
for Electron:

```bash
npm run rebuild:node
npm test
npm run rebuild
```

The current Vitest suite loads `better-sqlite3` in the integration layer. The shipped Node-API
prebuild is ABI-stable, so Node-hosted tests work without a source rebuild. If a source build
is installed for one runtime, run `npm run rebuild:node` before tests and `npm run rebuild`
afterwards for Electron. The current machine lacks the VC++ toolset, so the verified prebuild
path is used.

`npm run smoke:main` avoids the mismatch entirely:

1. It bundles `src/main/db/connection.ts` with esbuild.
2. It launches the Electron binary with `ELECTRON_RUN_AS_NODE=1`.
3. The native module therefore loads with Electron's ABI.
4. It creates a database in `os.tmpdir()`, verifies the pragmas, writes and reads a row, then
   deletes the temporary directory.

## 4. Current test coverage

### `tests/unit/points.test.ts`

- converts canonical scores to half-point integers;
- rejects non-half-point, negative, NaN and infinite values;
- round-trips without floating-point drift;
- rejects non-integer sums;
- formats scores with Italian decimal separators.

### `tests/unit/networkPolicy.test.ts`

- production denies all HTTP(S)/WebSocket requests;
- development allows only the exact Vite host;
- lookalike hosts and other ports are denied;
- malformed URLs are denied;
- non-network schemes are not treated as remote requests.

### Pairing tests (Step 2)

- `initialRanking.test.ts`: FIDE/FSI fallback rules, FIDE-first group, titles, accents,
  manual order, seeded random order, team average order, fractional averages and validation.
- `availability.test.ts`: inactive/withdrawn/paused filtering, late-entry byes, pairing-bye
  selection, bye exhaustion and team/individual award values.
- `colors.test.ts`: colour difference, absolute/strong/mild preferences, both-orientation
  evaluation, hard violations and first-round alternation.
- `matching.test.ts`: minimum-cost perfect matching, maximum cardinality, no-perfect cases,
  deterministic edge ordering, invalid graphs and brute-force oracle comparison up to 8
  vertices.
- `swiss.test.ts`: round-one S1/S2, bye selection, pause/late entry integration, no rematch,
  score-group stability, deterministic output, colour exceptions, team byes and validation.
- `berger.test.ts`: official 3/4, 5/6 and 7/8 golden tables, odd-field byes, double-cycle
  colour reversal and no repeated pair within a cycle.
- `teamBoards.test.ts`: average Elo, reserves, vacancies, B = 1/2/4/7/20, home/away colours
  and full board inversion.
- `tests/property/pairing.property.test.ts`: fast-check invariants for coverage, unique
  participants, eligible byes, no rematches, colour legality, input-order determinism and
  Berger pair uniqueness.

### Standings tests (Step 3)

- `standings.scoring.test.ts`: game and match scales, board conversion, bye/forfeit awards,
  requested-bye modes, team GP/MP derivation, pending-board match points and `_x2` round trip.
- `standings.tiebreaks.test.ts`: hand-calculated BH and BH-C1, repeated opponents in a double
  round robin, virtual opponents for every unplayed type, individual SB and team EMGSB,
  forfeit/BYE exclusion from WIN and BWG, odd-board pairing bye and match-level forfeit.
- `standings.ranking.test.ts`: ordered group partitioning, BH and SB ordering, DE applicable,
  non-applicable and still-tied subgroups, team DE on match points, stable ex aequo without a
  hidden TPN criterion, live `throughRound`, retroactive result and opponent corrections,
  round-robin Buchholz warning and individual GP warning.
- `standings.validation.test.ts`: duplicate participants/TPNs/rounds/tables, unknown entities,
  invalid bye and result combinations, invalid board data, invalid configuration, future-round
  filtering, empty inputs, two-sided forfeits, pending-encounter DE and warning hygiene.
- `tests/property/standings.property.test.ts`: fast-check determinism, input-order
  independence, exact integer values, BH-C1 ≤ BH, competition ranks, ex-aequo consistency and
  half-point round trips.

### Persistence and service tests (Step 4)

- `migration.test.ts`: schema tables/indexes, `schema_migrations`, `user_version`, pragmas,
  unique/foreign-key constraints, revision/audit rollback.
- `tournamentService.test.ts`: create/settings/status transitions, audit trail, preferences,
  events after commit, no event on failure, close/reopen recent.
- `preferences.test.ts`: removes only the selected recent entry, preserves other entries and
  last/export/import directories, leaves the tournament `.db` intact, treats unknown ids as a
  no-op without rewriting `preferences.json`, and removes entries whose file is missing.
- `activityAudit.test.ts`: descending revision order, total/offset/limit pagination, default
  page of 50, parsed payload objects, malformed `payload_json` fallback to `null`, no
  revision/audit-row/event writes during reads, invalid pagination rejection and
  `NO_TOURNAMENT` without an open file.
- `playersTeams.test.ts`: individual TPN assignment, full player fields, duplicate TPN, roster
  order, average Elo from first B active players, transfer confirmation/snapshot, TPN lock,
  game-history deletion block, team deletion block.
- `backupPortability.test.ts`: online backup/list/quick_check, manual rotation limited to app
  files, safe deletion of one app backup and its own sidecars while the active database stays
  intact/reopenable and other backups remain, rejection of traversal/foreign names/missing
  backups without side effects, restore, DB export/import, JSON export/import and malformed
  JSON rejection.
- `import.test.ts`: Italian and English CSV headers, XLSX values, invalid rows, SKIP/UPDATE/
  CREATE duplicate strategies, all-invalid no-op.
- `trustedSenders.test.ts` and `ipcValidation.test.ts`: ADMIN/PROJECTOR/PRINT roles, DTO
  checks, tie-break validation and plain-file-name restrictions. The IPC role guard also proves
  `preferences:removeRecent` is `FORBIDDEN` for `PROJECTOR` and untrusted windows while ADMIN
  reaches the no-op service result, that `backup:delete` is `FORBIDDEN` for
  `PROJECTOR`/untrusted senders while ADMIN reaches the open-tournament requirement, and that
  `audit:list` is `FORBIDDEN` for `PROJECTOR`/untrusted windows while ADMIN reaches
  `NO_TOURNAMENT`/`INVALID_INPUT` validation. Audit pagination DTO bounds are covered, and
  `uiLabels.test.ts` verifies all 33 emitted audit actions plus neutral fallbacks and
  UUID-free entity labels.
- All integration tests create their databases under `os.tmpdir()` and remove them afterwards;
  nothing is written inside the repository.

### Round manager tests (Step 5)

`tests/integration/roundManager.test.ts` covers:

- Swiss round 1 generation, DRAFT state, published results, completion and round 2 pairing with
  no rematch;
- odd fields with a pairing bye and the info warning;
- paused participants with the configured requested-bye award;
- late entrants with zero-point requested byes in every earlier round, including a 0.5
  requested-bye mode (the explicit zero override is verified in the standings row);
- manual rematch drafts allowed with a persisted `REMATCH` warning and warning acknowledgement;
- structural duplicate entities rejected without changing the draft;
- reopening a completed round, recalculating standings and marking a future round stale;
- worker failure and snapshot failure leaving rounds, revision and data untouched;
- destructive regeneration and previous-round-pending confirmation;
- a revision change while the worker runs returning `STALE_REVISION` with no commit;
- individual colour inversion;
- deterministic Berger schedules, scheduled byes, withdrawal forfeits and canonical late-entry
  rejection;
- team colour inversion for B = 1, 4 and 7;
- reserve-aware lineups with enforced/free order and vacancy forfeits;
- team board results updating GP and MP in one transaction;
- whole-match forfeit values and completion;
- published lineup correction requiring confirmation and a snapshot;
- cached-score divergence detection.

### Projector and print/PDF tests (Step 6)

- `tests/unit/printDocuments.test.ts`: age bands and Under/Over/Elo quick filters; roster
  fields and Elo fallback; filtered absolute ranking; ex aequo ties; 37-player roster and
  36-player standings pagination; 20-board team pairings/score sheets; blank score-sheet
  model (no stored results); crosstable double rounds with colour/round and team board detail;
  25-participant crosstable column/row pagination; structured `ROUND_NOT_FOUND`; document
  dispatcher and safe PDF naming.
- `tests/unit/projectorSync.test.ts`: scope-minimal event mapping, stale-revision ignore,
  backup/export ignore, tournament switch/close and restore full reloads.
- `tests/unit/step6Validation.test.ts`: print filters, print requests, print-ready overflow
  diagnostics and projector update/snapshot DTO validation.
- `tests/integration/projectorPrint.test.ts`: projector read model reflects committed results
  and revision changes, historical round selection, partial scope responses, filters preserving
  absolute positions, round-bound standings; `PrintService.buildDocument` for all five document
  kinds including team B=20, filtered standings, immutable build-time snapshot and unknown
  round errors.
- `tests/integration/ipcRoleGuard.test.ts`: Main rejects mutations and projector controls from
  the `PROJECTOR` role and untrusted senders with `FORBIDDEN`, allows the read-only projector
  snapshot, rejects trusted admin reads from the `PRINT` role and rejects print channels from
  non-print senders.
- `npm run smoke:step6`: builds a temporary Electron harness against the built print page and
  preload, generates every PDF kind for individual and team (B=20) tournaments plus double
  round-robin crosstable and quick filters, then verifies non-empty files, `%PDF-` signature,
  exact page count vs model, A4 portrait/landscape MediaBox, embedded fonts and text operators.
  It also launches the real built app with temporary `userData`, checks projector read-only
  preload and CSP, virtualised DOM counts, result update propagation after commit, filtered
  standings absolute rank, close/reopen full snapshot recovery, persisted
  `projector.json` preferences/bounds, local fonts/stylesheets and zero renderer errors.
- All test PDFs, harness bundles and userData stay under the OS temporary directory and are
  removed; none are written inside the repository.

### Packaging and release tests (Step 7)

- `tests/unit/packagingPaths.test.ts`: native binding lookup prefers
  `resources/app.asar.unpacked/node_modules/better-sqlite3/prebuilds/<platform>-<arch>.node`
  when present, falls back to local `node_modules` in development/tests, returns `null` for
  missing platform binaries, and `resolveWorkerFile` rewrites an `app.asar/out/main` base to
  the sibling `app.asar.unpacked` worker only when that file exists.
- `tests/integration/exampleTournament.test.ts`: `examples/demo-tournament.json` contains no
  e-mail/URL text, uses only fictional players ("Giocatore Uno"…), validates as
  `arbiterdesk-tournament` schema v1 with `CUSTOM_WEIGHTED_SWISS_V1`/`SIMPLIFIED_C07_V1`,
  imports atomically into a temporary `.db`, and yields 8 players, 2 completed rounds and no
  pending games.
- `tests/unit/uiLabels.test.ts`: covers the renderer presentation vocabulary (tournament/round
  status, BYEs, backup reasons, duplicate strategies, tie-break names), Italian round/standings
  warnings without codes or UUIDs, translated import row errors, and `UiError`
  message/detail separation. No Electron import is required.
- `npm run smoke:step6` also captures the rendered Admin and Projector text via CDP and checks
  that ruleset identifiers, revision/hash values, raw BYE/PENDING enums, worker/commit/
  userData/WAL wording and A4 orientation jargon never appear outside the technical info modal.
- `npm run smoke:packaged` (requires `npm run dist` or `electron-builder --dir`):
  - launches `release/win-unpacked/ArbiterDesk.exe` with `--remote-debugging-port`,
    `--user-data-dir` under the OS temp directory, `--host-resolver-rules=MAP * ~NOTFOUND`,
    dead HTTP(S)/ALL proxy env vars and `HTTP_PROXY` offline simulation; temporary
    `preferences.json` preseeded with temp last directories keeps any dialog navigation inside
    the smoke tree;
  - verifies `app:health`: `packaged: true`, `offline: true`, Electron 45.7.0,
    `nativeModulePath` under `resources/app.asar.unpacked/.../win32-x64.node` (exists) and
    `pairingWorkerPath` under `resources/app.asar.unpacked/out/main/workers/pairingWorker.js`
    (exists), and that `resources/app.asar` exists;
  - verifies the packaged **Manuale utente** guide on the fresh dashboard: header button and
    tooltip, 13 ordered sidebar topics, 13-card index with count, section navigation with
    position badge, both callouts, example and `<kbd>` badges, live search (`Buchholz` opens
    **Classifiche e spareggi** and clears the query), **Torna all’indice completo**, unknown
    search showing **Nessun risultato**, `F1` ignored while typing in the search field and
    opening/closing from the page, `Esc` closing, no raw identifiers and zero new console
    errors;
  - checks the real packaged admin renderer has production CSP `connect-src 'none'`, only
    `file://` resources and zero HTTP(S)/WebSocket requests (also via CDP `Network` events);
  - drives real native Save/Open dialogs using Win32 activation (`AttachThreadInput` /
    `SetForegroundWindow` on the `#32770` dialog) plus clipboard paste and Enter: creates a
    fictional individual Swiss tournament `.db` in a
    temp folder, creates 2 players through IPC, imports 6 more from CSV,
    generates/publishes/completes rounds 1–2 through the unpacked Swiss worker with no
    rematches, enters results and verifies 8 standings rows, six tie-break columns, exact
    half-point sum (16), manual backup creation and SQLite `quick_check`;
  - opens the packaged projector window and verifies read-only preload keys, no
    `window.arbiterDesk`/Node globals, CSP, local file:// stylesheets/fonts, filtered standings
    header with absolute position, zero console errors, and persisted
    `userData/projector.json` theme/view/filter;
  - exercises the CRUD audit flows through the real packaged renderer UI: **Copie di sicurezza**
    creates an extra manual backup via **Crea copia di sicurezza**, deletes only that row via
    **Elimina** (accepting the native JS confirmation), verifies the file and sidecars disappear,
    all previously listed backups and the active tournament remain intact, and the IPC backup
    list matches; **Attività** on the individual tournament shows all 20 recorded operations
    (newest `Torneo ripristinato da una copia` first) with Italian action labels and revision
    badges, expands `Dettagli tecnici` to confirm UUIDs/codes/payload stay hidden behind the
    closed details element, and leaves audit total/revision unchanged;
  - on the team `DRAFT` round the **Modifica abbinamenti** modal opens from **Turno 1 · Bozza**
    with four `TPN · name` team selects and no UUIDs; swapping the home teams between the two
    tables via the UI select controls saves and persists manual origin (`origin = MANUAL`,
    `isManual = true`); a duplicate participant edit is blocked locally with the Italian message
    (`Tavolo 2: il partecipante compare già al tavolo 1.`) while the modal stays open and
    revision/matches/audit stay unchanged; cancelling, reopening and restoring the original
    pairings through the UI keeps manual origin; **Attività** then shows 53 entries with 50 on
    page 1, Italian labels including `Abbinamenti aggiornati`, and **Successiva**/**Precedente**
    navigate to the remaining 3 oldest rows (including `Torneo creato`) read-only;
  - exports all five individual PDF kinds (roster, pairings, score sheets, filtered standings,
    landscape crosstable) and a team pairings PDF through hidden `PRINT` page + native save
    dialogs; checks `%PDF-`, size > 1000 bytes and A4 landscape MediaBox for crosstable;
  - exports JSON through a native save dialog and verifies schema/tables/players/rounds;
  - reopens completed round 1, corrects a historical result (retroactive snapshot), restores
    the earlier manual backup and verifies round 1 is completed with the original result and
    standings recomputed; closes the tournament;
  - creates a team tournament with `boardsPerTeam = 6` (B > 4) and four teams of 7 players
    (reserve), runs the UI draft pairing editor checks above, saves a lineup including the
    reserve, checks reserve on board 6 with home/away board-colour parity, inverts the team
    match (home/away and all 6 board colours swap), publishes, enters board results, completes
    round 1, verifies 4 team standings rows, match points and tie-breaks, checks team
    **Attività** pagination (53 entries, 50 on page 1, 3 oldest on page 2) and exports a team
    PDF;
  - closes the app gracefully, relaunches with the same temp `userData`, reopens both
    tournaments from persisted recent ids, verifies round/results/standings/team B=6/28 players
    and projector.json persisted across restart; closes the team tournament and removes it
    from the recent list via **Rimuovi dai recenti** on the dashboard (accepting the native JS
    confirmation), verifies only that entry disappears from UI and `preferences.json` while
    `squadre.db` remains on disk, passes `quick_check` and still contains 28 players; checks Main
    logs have no `ERR_FILE_NOT_FOUND`, `NODE_MODULE_VERSION`/ABI mismatch, module/load failures
    or remote HTTP(S) lines; asserts no `.db/.db-wal/.db-shm` appeared under
    `release/win-unpacked`;
  - all generated DBs, PDFs, JSON, backups, harness files and temp userData/preferences are
    deleted in `finally`; nothing is left in the repository.
- `npm run dist` generates (but does not commit) `release/ArbiterDesk-Setup-0.1.0-x64.exe` and
  `release/ArbiterDesk-Portable-0.1.0-x64.exe`; electron-builder output, `release/` and `out/`
  stay ignored by Git.

### Draft pairing editor tests (CRUD audit)

- `tests/unit/draftPairings.test.ts` (pure renderer helper, no Electron import): row
  normalization preserves table numbers, bye types and untouched rows; bye rows stay
  single-sided; missing match selections and missing bye participants are rejected with Italian
  messages; self-pairing is rejected; duplicates across tables and between matches/byes in both
  orders are rejected; a valid two-table swap passes and preserves the bye; eligible options
  exclude inactive, withdrawn, paused and future-entry participants, requested-bye options use
  paused participants, and labels show TPN + name without UUIDs.
- Round-manager integration tests continue to cover backend structural validation, manual
  rematches as warnings, colour inversion, snapshots and revision guards; `npm run
  smoke:packaged` verifies the modal end to end in the packaged renderer (valid UI swap,
  manual persistence, invalid duplicate blocked locally without commit, restored state and
  `Abbinamenti aggiornati` visible in **Attività**).

### Offline user guide tests (Steps 1–3)

- `tests/unit/userGuide.test.ts` (pure renderer modules, no Electron or network import):
  thirteen unique section ids in declared order for the requested topics (welcome, first start,
  settings, players/teams/import, rounds, pairings, results, reopen, standings, projector,
  print, security/FAQ), complete index/title/summary parity, no empty section, summary, block,
  list entry or key, every section containing a paragraph and both `when` and `warning`
  callouts, all six block kinds present (paragraph, steps, bullets, callout, example, keys),
  real shortcut badges (`1`/`2`/`=`/`0`/`F`/arrows, `F11`/`Esc`, `Invio`/`Esc`, `F1`/`Esc`),
  real UI labels across the guide, offline/security/backup wording, a sentence-level guard
  that permits certification/compliance statements only when negated, and no UUID, TODO or
  placeholder text in searchable content.
- Search assertions cover accent/apostrophe/dash normalization, empty queries, title and body
  matches for the new section ids, multi-token AND semantics, relevance ordering with title
  matches first, excerpt extraction and unrelated queries returning no sections. The suite
  makes no network call and opens no file.

## 5. Smoke test guarantee

`npm run smoke:main` must:

- load the actual connection module, not a duplicated copy of the pragmas;
- confirm `foreign_keys = 1`;
- confirm `journal_mode = wal`;
- confirm `synchronous = 2` (FULL);
- confirm `busy_timeout = 5000`;
- create a table, insert a row and read it back;
- remove its temporary directory even on failure.

It must not create `.db`, `.db-wal`, `.db-shm` or `backups/` inside the repository.

## 6. Future test matrix

Step 2 (pairing) — implemented:

- official Berger golden fixtures for 3–8 and larger fields;
- no rematch, maximum coverage, deterministic output;
- brute-force oracle comparison for small weighted matchings;
- BYE eligibility exhaustion;
- colour constraints with solvable and unsolvable brackets;
- team boards `B = 1, 2, 4, 7, 20`;
- roster order with reserves and vacancies.

Step 3 (standings) — implemented:

- independent numeric fixtures for BH, BH-C1, SB, GP, DE, WIN, BWG;
- virtual opponents for every unplayed-round type;
- retroactive result and opponent correction cascading through later rounds;
- `3-1-0` game and match scoring and team `EMGSB`;
- odd `boardsPerTeam` and `PAIRING_BYE` at `B / 2` game points;
- stable ex aequo handling without hidden TPN criteria.

Step 4 (persistence) — implemented:

- migration from an empty database and schema verification;
- foreign keys, unique constraints and rollback of data/revision/audit;
- tournament/session/repository services on temporary databases;
- backup verification, rotation and restore;
- DB and JSON export/import round trips and malformed JSON rejection;
- CSV/XLSX header mapping, invalid rows and duplicate strategies;
- sender-role and DTO validation with ADMIN/PROJECTOR roles.

Step 5 (workflow) — implemented:

- draft generation, manual edits, publication, results, reopening;
- paused, late, withdrawn and forfeit scenarios;
- snapshot failure aborts mutation;
- stale future-round detection;
- worker failure and revision-change rejection without partial writes;
- team lineups for B = 1, 4, 7 and vacancy forfeits;
- cached GP/MP verification.

Step 6 (projector/print) — implemented:

- read-only IPC rejection for projector window;
- snapshot refresh after missed events;
- PDF signature, `%PDF-`, page count/A4 MediaBox/fonts/text selectable checks;
- long names, many participants, ties, double round robin, B=20 and quick filters;
- live projector update from an Admin result commit and close/reopen snapshot recovery.

Step 7 (release) — implemented:

- packaged executable starts with hostname resolution/proxy disabled and zero HTTP(S) requests;
- native module (explicit `nativeBinding`) and pairing worker resolve to and load from
  `app.asar.unpacked`; health diagnostics report the exact paths;
- database, backups and preferences persist in user-writable temp locations after restart;
- native Save/Open dialogs (driven by Win32 `SwitchToThisWindow`/`AttachThreadInput` activation
  plus clipboard/SendKeys), all five individual PDFs + team PDF, JSON export, backup/restore,
  historical result reopening and projector window work in the packaged build.

Manual desktop checks still recommended: click through the NSIS installer wizard/uninstaller
and launch the portable one-file executable once; verify physical second-monitor fullscreen
placement and visually inspect printed PDFs. These are not automated in `smoke:packaged`.

## 7. Manual acceptance checklist (Step 1)

- `npm run dev` opens a window titled `ArbiterDesk`.
- The shell shows “ArbiterDesk — Setup completato”.
- Health values populate without an error.
- Database state reads `chiuso` at startup.
- No request to a remote host appears in Chromium logs.
- Fonts render as Inter and JetBrains Mono, including tabular numerals.
- Closing the window quits the application on Windows.

## 8. Step 2 acceptance

```bash
npm run typecheck
npm test
npm run build
```

Expected at the time of writing: **10 test files, 85 tests passed**. The suite includes the
fast-check property file and the brute-force matching oracle. The pairing engine is pure, so
these tests do not require Electron or a native module rebuild.

## 9. Step 3 acceptance

```bash
npm run typecheck
npm test
npm run build
```

Expected at the time of writing: **15 test files, 143 tests passed**. The suite adds the
standings unit fixtures, validation matrix and fast-check invariants. The standings engine is
pure, so these tests do not require Electron or a native module rebuild.

## 10. Step 4 acceptance

```bash
npm run typecheck
npm test
npm run build
npm run rebuild
npm run smoke:main
```

Expected at the time of writing: **22 test files, 173 tests passed**. The integration layer
creates every database under `os.tmpdir()` and deletes it. `npm run rebuild:node` cannot compile
from source on the current machine (no VC++ toolset) but the Node-API prebuild loads under both
Node 22 and Electron 45; `npm run rebuild` verifies the Electron path, and `npm run smoke:main`
checks the actual pragmas and a write/read round trip. Runtime UI verification is performed by
launching the built Electron app with CDP and checking the preload API, CSP, local assets and
zero remote requests.

## 11. Step 5 acceptance

```bash
npm run typecheck
npm test
npm run smoke:rounds
npm run build
npm run rebuild
npm run smoke:main
```

Expected at the time of writing: **23 test files, 191 tests passed**. The round-manager suite
creates temporary tournaments, generates Swiss and Berger rounds, publishes them, enters
individual and team results, edits drafts, corrects and reopens historical rounds, verifies
snapshots and stale hashes, and checks worker/snapshot/revision failure paths without partial
mutations. `npm run smoke:rounds` runs that flow. `npm run build` also emits
`out/main/workers/pairingWorker.js`; the built worker was exercised directly with a plain
pairing input. Runtime verification loads the built Electron renderer via CDP, opens a seeded
tournament through `tournament.openRecent`, generates a round through the built worker,
publishes it, enters a result and renders the Turni/Classifica tabs. It confirms zero console
errors, `connect-src 'none'`, local fonts and no `require`/`process`/`Buffer` in the renderer.

## 12. CRUD audit completion acceptance

```bash
npm run typecheck
npm test
npm run build
npm run smoke:main
npm run smoke:rounds
npm run smoke:step6
npm run dist
npm run smoke:packaged
```

Actual results: `typecheck` passed; `npm test` passed **34 files / 249 tests**; `build` passed;
`smoke:main` passed; `smoke:rounds` passed **18 tests**; `smoke:step6` passed with 17 PDFs
(2,273,438 bytes); `dist` produced `release/ArbiterDesk-Setup-0.1.0-x64.exe` (140,350,844 bytes)
and `release/ArbiterDesk-Portable-0.1.0-x64.exe` (126,385,600 bytes) via the verified Node-API
prebuild fallback; `smoke:packaged` passed all existing offline/CSP/role/PDF/restart checks plus
the new UI checks described in section 4 (backup deletion, individual/team **Attività** with
pagination and hidden technical details, **Modifica abbinamenti** valid swap, invalid duplicate
rejection and manual-origin restore, dashboard **Rimuovi dai recenti** preserving the `.db`). Screenshots
`docs/screenshots/admin-rounds.png` and `docs/screenshots/projector-pairings.png` were
recaptured from the new packaged build importing `examples/demo-tournament.json` with a temp
harness outside the repository, which was removed afterwards. Remaining manual checks: NSIS
install/uninstall click-through, portable one-file desktop launch, physical second-monitor
fullscreen placement and human visual inspection of printed PDFs.

## 13. Offline user manual acceptance

```bash
npm run typecheck
npm test
npm run build
npm run dist
npm run smoke:packaged
```

Actual results: `typecheck` passed; `npm test` passed **35 files / 265 tests** including
`tests/unit/userGuide.test.ts` (13 ordered topics, 37 real UI labels, callouts/examples/keyboard
badges, offline/security/backup wording, certification-limit guard and local search); `build`
passed; `dist` produced `release/ArbiterDesk-Setup-0.1.0-x64.exe` (140,368,044 bytes) and
`release/ArbiterDesk-Portable-0.1.0-x64.exe` (126,406,128 bytes, unsigned, untracked) via the
verified Node-API prebuild fallback; `smoke:packaged` passed all existing offline/CSP/role/PDF/
restart/CRUD checks plus `verifyGuideUi` on the packaged renderer (header **Manuale utente**
button and F1 tooltip, 13 ordered sidebar topics, 13-card index, section badge/callouts/example/
`<kbd>` badges, live search and **Torna all’indice completo**, **Nessun risultato**, F1 ignored
while typing and F1/Esc toggle, zero console errors). PDF sizes: roster 49,167 B, pairings
34,702 B, scoresheets 75,890 B, standings 54,725 B, crosstable 66,304 B, team pairings
52,115 B. Remaining manual desktop checks: NSIS install/uninstall click-through, portable
one-file launch, physical second-monitor fullscreen placement and human PDF inspection.

# Testing Strategy

## 1. Layers

| Layer | Tool | Scope |
|---|---|---|
| Unit | Vitest | Pure shared utilities, pairing, standings, tie-breaks |
| Property | Vitest + fast-check (Steps 2–3) | Matching/standings invariants, determinism, colour constraints |
| Integration | Vitest + temporary SQLite files | Repositories, migrations, rollback, backups, import/export |
| Native smoke | Electron as Node | `better-sqlite3` ABI, pragmas, file persistence |
| UI/manual | Electron | Window launch, IPC health check, projector, PDF |
| Packaged smoke | Installed app (Step 7) | Offline startup, persistence, export, restore |

Step 1 implements the first layer plus the native and manual UI smoke checks. Step 2 adds
pure unit and property tests for the pairing engine. Step 3 adds pure unit and property tests
for standings and tie-breaks. Step 4 adds integration tests on temporary SQLite files plus the
typed IPC validation and sender-role checks. UI/projector checks remain manual or CDP-assisted.

## 2. Commands

```bash
npm run typecheck      # strict TypeScript, Main/preload/shared and renderer
npm test               # Vitest run
npm run test:watch     # Vitest watch mode
npm run build          # electron-vite production bundles
npm run rebuild        # best-effort source rebuild + verified N-API fallback
npm run rebuild:source # force @electron/rebuild (requires C++ build tools)
npm run rebuild:node   # rebuild better-sqlite3 for the local Node ABI
npm run smoke:main     # Electron-ABI SQLite smoke test in the OS temp dir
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

1. `npm install`
2. `npm run rebuild` — source rebuild when possible, otherwise verified N-API prebuild.
3. `npm run dev` or `npm run build && npm start`.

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
- `playersTeams.test.ts`: individual TPN assignment, full player fields, duplicate TPN, roster
  order, average Elo from first B active players, transfer confirmation/snapshot, TPN lock,
  game-history deletion block, team deletion block.
- `backupPortability.test.ts`: online backup/list/quick_check, manual rotation limited to app
  files, restore, DB export/import, JSON export/import and malformed JSON rejection.
- `import.test.ts`: Italian and English CSV headers, XLSX values, invalid rows, SKIP/UPDATE/
  CREATE duplicate strategies, all-invalid no-op.
- `trustedSenders.test.ts` and `ipcValidation.test.ts`: ADMIN/PROJECTOR roles, DTO checks,
  tie-break validation and plain-file-name restrictions.
- All integration tests create their databases under `os.tmpdir()` and remove them afterwards;
  nothing is written inside the repository.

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

Step 5 (workflow):

- draft generation, manual edits, publication, results, reopening;
- snapshot failure aborts mutation;
- stale future-round detection;
- keyboard result entry and focus progression.

Step 6 (projector/print):

- read-only IPC rejection for projector window;
- snapshot refresh after missed events;
- PDF signature and page structure checks;
- long names, many participants and high board counts.

Step 7 (release):

- installed/packaged app starts with network disabled;
- native module loads from `asarUnpack`;
- database persists after restart;
- all PDF exports and backups work offline.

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

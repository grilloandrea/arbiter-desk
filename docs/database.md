# Database Design

## 1. Storage model

- One SQLite file per tournament.
- File extension: `.db`.
- SQLite is accessed exclusively from the Electron Main process through `better-sqlite3`.
- The user creates, opens or imports a tournament `.db` through native dialogs in Main. A
  tournament database is never stored inside the application bundle, the asar archive or the
  repository; in packaged builds it is written only to a user-writable location chosen by the
  organiser (and `backups/` is created next to it in that same writable directory).
- `preferences.json` and `projector.json` live in Electron `userData`
  (`%APPDATA%\ArbiterDesk` in packaged Windows builds), never in the installation folder or
  inside `app.asar`.
- Backups are written next to the database in a `backups/` directory and are excluded from
  Git. Installers, build outputs and test databases are ignored by Git as well.

## 2. Implemented connection settings

`src/main/db/connection.ts` opens a database with:

```sql
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;
PRAGMA busy_timeout = 5000;
```

`journal_mode = WAL` is verified immediately after being set; the connection is closed and
an error is thrown if SQLite does not confirm WAL mode.

`DatabaseManager` owns at most one connection and exposes `open`, `requireConnection`,
`close`, `filePath` and `status`. `TournamentSession` wraps it with a single-writer
`CommandQueue`, migrations, repositories and the mutation/revision/audit contract.

## 3. Conventions

- Primary keys and foreign keys: `TEXT` UUID.
- Timestamps: `TEXT` ISO-8601 UTC.
- Booleans: `INTEGER` constrained to `0` or `1`.
- Structured data: `TEXT` JSON with application validation.
- Scores: `INTEGER` half-points (`_x2`).
- Historical rows use `ON DELETE RESTRICT`; destructive tournament deletion is handled as a
  dedicated, audited operation.
- Each tournament has a monotonically increasing `revision` used to invalidate renderer
  read models and to ignore stale IPC responses.

Tie-break values are not persisted: the pure standings engine derives them from source results
on every calculation. BH, BH-C1, GP and DE use `_x2`; individual SB and team EMGSB use exact
`_x4` quarter-points; WIN and BWG are counts. Neither table nor export stores a stale
tie-break value.

Half-point mapping:

| Display | Stored |
|---|---:|
| 0 | 0 |
| 0.5 | 1 |
| 1.0 | 2 |
| 1.5 | 3 |
| 2.0 | 4 |
| 3.0 | 6 |

## 4. Schema v1

The migration is implemented in `src/main/db/migrations/v1.ts`. The schema below is the fixed
contract for the engine, repositories and UI.

### `schema_migrations`

| Column | Type | Notes |
|---|---|---|
| `version` | INTEGER | Primary key |
| `name` | TEXT | Migration name |
| `applied_at` | TEXT | ISO timestamp |

### `tournaments`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK, UUID |
| `name` | TEXT | Not null |
| `mode` | TEXT | `INDIVIDUAL`, `TEAM` |
| `pairing_system` | TEXT | `SWISS`, `ROUND_ROBIN` |
| `pairing_ruleset` | TEXT | `CUSTOM_WEIGHTED_SWISS_V1` |
| `tiebreak_ruleset` | TEXT | `SIMPLIFIED_C07_V1` |
| `round_robin_cycles` | INTEGER | `1` or `2`, default `1` |
| `total_rounds` | INTEGER | `>= 1` |
| `boards_per_team` | INTEGER | `>= 1`, default `4` |
| `enforce_board_order` | INTEGER | Boolean, default `1` |
| `scoring_game` | TEXT | `1-0.5-0`, `3-1-0` |
| `scoring_match` | TEXT | `2-1-0`, `3-1-0` |
| `initial_ranking_rule` | TEXT | Ranking rule identifier |
| `initial_seed` | TEXT | Optional deterministic seed |
| `initial_color` | TEXT | `W` or `B` |
| `tie_breaks` | TEXT | Ordered JSON array |
| `bye_points_mode` | REAL | `0` or `0.5` |
| `category_reference_year` | INTEGER | Reference for Under/Over filters |
| `status` | TEXT | `SETUP`, `ACTIVE`, `COMPLETED` |
| `revision` | INTEGER | Starts at `0` |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

### `teams`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `tournament_id` | TEXT | FK → `tournaments.id` |
| `tpn` | INTEGER | `>= 1`, unique per tournament |
| `name` | TEXT | Not null |
| `club` | TEXT | Nullable |
| `average_elo` | REAL | Display/export value |
| `average_elo_sum` | INTEGER | Exact comparison support |
| `average_elo_count` | INTEGER | Exact comparison support |
| `is_withdrawn` | INTEGER | Boolean |
| `paused_rounds` | TEXT | JSON array |
| `created_at` | TEXT | ISO timestamp |

### `players`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `tournament_id` | TEXT | FK → `tournaments.id` |
| `team_id` | TEXT | Nullable FK → `teams.id` |
| `tpn` | INTEGER | Nullable, unique per tournament |
| `roster_order` | INTEGER | Nullable, unique per team |
| `first_name` | TEXT | Not null |
| `last_name` | TEXT | Not null |
| `gender` | TEXT | `M` or `F`, default `M` |
| `birth_year` | INTEGER | Nullable |
| `title_category` | TEXT | `GM`, `IM`, `FM`, `CM`, `M`, `CN`, `1N`, `2N`, `3N`, `NC` |
| `elo_fide` | INTEGER | Default `0` |
| `elo_fsi` | INTEGER | Default `0` |
| `federation` | TEXT | Default `ITA` |
| `fide_id` | TEXT | Nullable |
| `is_active` | INTEGER | Boolean |
| `paused_rounds` | TEXT | JSON array |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

Application-level rules:

- Individual tournament: `team_id` is null and `tpn` is set.
- Team tournament: `team_id` and `roster_order` are set; `roster_order` covers starters and
  reserves, not only `1..boards_per_team`.
- TPNs are immutable after round 1 is published; late entrants receive the next available
  number.

### `rounds`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `tournament_id` | TEXT | FK → `tournaments.id` |
| `round_number` | INTEGER | `>= 1`, unique per tournament |
| `status` | TEXT | `DRAFT`, `PUBLISHED`, `COMPLETED` |
| `engine_version` | TEXT | Nullable |
| `input_hash` | TEXT | Nullable, canonical pairing input |
| `pairing_seed` | TEXT | Nullable |
| `generated_at` | TEXT | Nullable |
| `published_at` | TEXT | Nullable |
| `completed_at` | TEXT | Nullable |

### `matches`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `round_id` | TEXT | FK → `rounds.id` |
| `table_number` | INTEGER | `>= 1`, unique per round |
| `white_entity_id` | TEXT | Player or team ID |
| `black_entity_id` | TEXT | Player or team ID, null for bye |
| `white_match_pts_x2` | INTEGER | Match points × 2 |
| `black_match_pts_x2` | INTEGER | Match points × 2 |
| `white_board_pts_x2` | INTEGER | Board/game points × 2 |
| `black_board_pts_x2` | INTEGER | Board/game points × 2 |
| `bye_type` | TEXT | `NONE`, `PAIRING_BYE`, `REQUESTED_BYE`, `FORFEIT`, `SCHEDULED_BYE` |
| `origin` | TEXT | `ENGINE`, `MANUAL`, `BERGER`, `LATE_ENTRY`, `ABSENCE` |
| `is_manual` | INTEGER | Boolean |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

For individual tournaments, match points and board points carry the same score. For team
tournaments they represent match points and game points respectively.

Polymorphic entity references are validated by repositories and integrity tests because
SQLite cannot express a foreign key that targets two different tables.

### `games`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `match_id` | TEXT | FK → `matches.id` |
| `board_number` | INTEGER | `1` individual; `1..B` team |
| `white_player_id` | TEXT | Nullable FK → `players.id` |
| `black_player_id` | TEXT | Nullable FK → `players.id` |
| `result` | TEXT | `PENDING`, `1-0`, `0-1`, `1/2-1/2`, `1F-0F`, `0F-1F`, `0F-0F`, `BYE` |
| `created_at` | TEXT | ISO timestamp |
| `updated_at` | TEXT | ISO timestamp |

The constraint `board_number <= boards_per_team` is enforced by the service layer, not by a
hard-coded database limit. This keeps boards per team unbounded.

### `pairing_warnings`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `round_id` | TEXT | FK → `rounds.id` |
| `match_id` | TEXT | Nullable FK → `matches.id` |
| `entity_id` | TEXT | Nullable |
| `code` | TEXT | Warning code |
| `severity` | TEXT | `INFO`, `WARNING`, `ERROR` |
| `details_json` | TEXT | JSON payload |
| `acknowledged` | INTEGER | Boolean |
| `created_at` | TEXT | ISO timestamp |

Arbitration warnings are non-blocking. Structural corruption errors remain blocking.

### `audit_log`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | PK |
| `tournament_id` | TEXT | FK → `tournaments.id` |
| `revision` | INTEGER | Revision after the mutation |
| `action` | TEXT | Command/action identifier |
| `entity_type` | TEXT | Nullable |
| `entity_id` | TEXT | Nullable |
| `payload_json` | TEXT | JSON payload |
| `created_at` | TEXT | ISO timestamp |

## 5. Indexes

- `teams(tournament_id, tpn)`
- `teams(tournament_id, is_withdrawn)`
- `players(tournament_id, tpn)`
- `players(team_id, roster_order)`
- `players(tournament_id, is_active)`
- `matches(round_id)`
- `matches(white_entity_id)`
- `matches(black_entity_id)`
- `games(match_id)`
- `games(white_player_id)`
- `games(black_player_id)`
- `pairing_warnings(round_id)`
- `audit_log(tournament_id, revision)`

## 6. Migration policy

- Migrations are embedded TypeScript modules bundled into Main, never files discovered by a
  runtime path inside `asar`.
- `PRAGMA user_version` and `schema_migrations` track applied versions.
- Migration `v1` creates the complete schema above and all indexes.
- Each migration runs in its own transaction. A failure leaves the previous version intact.
- Opening an existing file runs pending migrations before any repository access.
- An unknown/newer migration version aborts opening the file instead of silently downgrading.
- Applied migrations are never edited; corrections require a new migration.

## 6.1 Repositories and session

- `src/main/db/repositories` contains prepared-statement repositories for tournament, team,
  player, audit and round reads.
- `TournamentSession` owns the connection and serialises every operation through
  `CommandQueue`.
- Every mutation runs in one `better-sqlite3` transaction, increments
  `tournaments.revision`, updates `updated_at`, appends `audit_log`, then commits.
- No mutation broadcasts before commit. A thrown task rolls back data, revision and audit.
- `team.average_elo` is recalculated from the first `boards_per_team` active players in
  `roster_order`, using FIDE Elo when non-zero and FSI Elo otherwise. The exact `sum` and
  `count` are stored for deterministic comparison.
- Individual `players.tpn` and team `players.roster_order` can be reordered before round 1 is
  published. After that the order is locked.
- A transfer between teams after the tournament starts requires explicit confirmation, a
  verified snapshot and an audit entry. Deleting a player with recorded games or a team with
  players/matches is rejected.

## 6.2 Application preferences

`userData/preferences.json` stores recent tournaments (opaque recent ids and display paths),
last open/export/import directories and is written with a temporary file plus atomic rename.
It is never part of a tournament database and never leaves the machine.
`userData/projector.json` stores projector bounds, selected display/fullscreen, view, round,
standings quick filter, theme and auto-scroll settings; it is display state only, written by
the same temp-file + atomic-rename pattern, and requires no schema migration. In packaged
Windows builds `userData` resolves to `%APPDATA%\ArbiterDesk`.

## 6.3 Round manager persistence

No schema v2 is required. The Step 5 round manager uses the existing tables:

- `rounds.status` implements `DRAFT -> PUBLISHED -> COMPLETED -> PUBLISHED`.
- `rounds.engine_version` stores `0.2.0` for Swiss or `BERGER_V1` for round robin.
- `rounds.input_hash` stores the canonical FNV-1a hash of the pure pairing input. Stale
  detection recomputes it from source data and compares it with the stored value.
- `matches.origin`/`is_manual` distinguish engine, Berger, late entry, absence and manual
  draft edits.
- `games` stores one board for individual matches and `1..boards_per_team` boards for team
  matches. A team vacancy is a forfeit result with a null player id.
- `matches.white_*`/`black_*` totals are a cache derived from games and the pure scoring
  helpers. They are recomputed in the same transaction as a result or lineup change and checked
  for divergence. They are never used as the authoritative standings source.
- `pairing_warnings` stores non-blocking warnings with `details_json` containing the message,
  table and entity ids. `acknowledged` is the arbiter's read receipt.
- A late-entry requested bye is a normal `REQUESTED_BYE` match with `origin = LATE_ENTRY`.
  The standings adapter maps that origin to an explicit zero-point
  `requestedByePointsX2` override, so it is not confused with a configured 0.5 pause bye.
- A team match with `bye_type = FORFEIT` stores the winner in the cached totals; the standings
  adapter derives `forfeitWinnerEntityId` from those totals. A double forfeit is a normal match
  with `0F-0F` boards.
- A round-robin participant added after round 1 is rejected; the schema does not store a
  historical schedule snapshot because the schedule is reconstructed deterministically from
  TPN and the persisted round 1.

Every mutation still increments `tournaments.revision`, appends `audit_log` and broadcasts
only after commit. Generation and destructive regeneration take a verified snapshot first;
retroactive result/lineup corrections use `snapshotAndMutate`.

## 7. Backup policy (implemented in Step 4, verified packaged in Step 7)

WAL mode means copying only the `.db` file can miss committed pages still present in the WAL.
Every snapshot therefore uses SQLite's Online Backup API inside the tournament's writable
directory (never inside the installation, asar or source repository):

1. Serialise the operation through the single-writer queue.
2. Create `backups/` next to the tournament database.
3. Call `database.backup(temporaryPath)`.
4. Open the backup read-only and run `PRAGMA quick_check`.
5. Atomically rename the temporary file to a timestamped, reason-tagged name containing the
   tournament name, UTC timestamp, reason and optional round number.
6. Delete temporary sidecars and rotate only `arbiterdesk-*.db` files created by the app.
7. Only after a verified snapshot start the mutation.
8. Abort the mutation if the snapshot fails.

Mandatory snapshots: round generation/regeneration, mass import, retroactive result/lineup
changes, backup restore, database/JSON import and destructive deletion.
`TournamentSession.snapshot()` is used by round generation/regeneration;
`TournamentSession.snapshotAndMutate()` performs an atomic snapshot plus guarded mutation for
retroactive corrections and lineup corrections.

`backupService` never deletes unrelated files in `backups/`. A filename must match
`arbiterdesk-*.db`; path traversal is rejected.

Restore sequence: verify candidate `quick_check` and tournament id, snapshot the current file,
close the connection, copy to a temporary file, verify again, remove the destination and its
WAL/SHM sidecars, atomically rename, reopen and run migrations. The restore is audited and
broadcast with scope `RESTORE`.

## 8. Portability

- `.db` export uses the Online Backup API, not a raw copy, and passes `quick_check`.
- `.json` export is a versioned document:
  `format = arbiterdesk-tournament`, `schemaVersion = 1`, `exportedAt`, `appVersion`,
  `rulesets`, and the raw rows of `tournaments`, `teams`, `players`, `rounds`, `matches`,
  `games`, `pairing_warnings` and `audit_log`. All score values remain raw `_x2`.
- JSON import validates format, schema version, table names, column types, JSON fields,
  supported rulesets and referential integrity before writing.
- JSON import writes into a temporary database, runs `quick_check`, then atomically replaces
  the destination. It uses one transaction and never leaves a half-imported file.
- Database import verifies the candidate, snapshots the current session, closes it, copies and
  verifies the destination, reopens and broadcasts.
- File writes use a temporary file plus atomic rename.

## 9. CSV/XLSX import

- `papaparse` parses CSV locally; `xlsx` reads the first XLSX/XLS sheet with formulas,
  styles, HTML and VBA disabled. No macro or formula is executed.
- The header row is analysed and mapped to Italian/English aliases for name, surname, team,
  club, TPN, roster order, title, gender, birth year, Elo FIDE/FSI, federation, FIDE id and
  active flag.
- The Main process keeps the parsed rows under an opaque token; the renderer receives headers,
  a sample preview and the suggested mapping. It never receives a filesystem path it can use.
- Duplicate strategy is explicit before commit: `SKIP`, `UPDATE` or `CREATE`.
- The import is one transaction. Row validation errors are reported without partial hidden
  writes; valid rows can be committed together, while an all-invalid file leaves revision,
  audit and data untouched.
- A verified snapshot is created before a non-empty mass import.
- Teams are created or updated from a `teamName` column; players receive the next roster order
  or TPN when the file omits it. Team Elo averages are recalculated at the end of the
  transaction.

## 10. Packaged schema and native storage (Step 7)

- Migrations are TypeScript modules embedded in the Main bundle (`out/main/index.js`); applying
  pending migrations and verifying `schema_migrations`/`user_version` runs identically in
  development and packaged builds with no runtime read from a source path or asar path.
- `better-sqlite3` is external to the electron-vite Main bundle and installed under
  `node_modules/better-sqlite3` with its ABI-stable Node-API prebuilds. In the packaged app,
  `electron-builder.yml` unpacks the whole module and all `*.node` files to
  `resources/app.asar.unpacked`. `src/main/db/connection.ts` resolves
  `prebuilds/<platform>-<arch>.node` from that unpacked tree and passes it explicitly as
  `nativeBinding`; development/test runs fall back to local `node_modules`. The package is never
  rebuilt for Node inside the packaged artifact; `npm run rebuild` verifies/prepares the Electron
  ABI before `npm run build`/`npm run dist`.
- `app:health` returns `packaged`, `nativeModulePath` and `pairingWorkerPath` (read-only
  diagnostics). `npm run smoke:packaged` asserts the paths start with
  `resources/app.asar.unpacked`, exist on disk and are used by a working open database.
- The schema, WAL/WAL-SHM sidecars, backups, JSON portability format and `_x2`/`_x4` score
  conventions are unchanged from schema v1; Step 7 adds no migration.

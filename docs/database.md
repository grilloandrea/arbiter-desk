# Database Design

## 1. Storage model

- One SQLite file per tournament.
- File extension: `.db`.
- SQLite is accessed exclusively from the Electron Main process through `better-sqlite3`.
- The future user flow will open a file, create a new file, or import a copy. A tournament
  database is never stored inside the application bundle or the repository.
- Backups are written next to the database in a `backups/` directory and are excluded from
  Git.

## 2. Implemented connection settings (Step 1)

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
`close` and `status`. It is a foundation only: no schema migration or tournament database is
created during Step 1.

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

## 4. Target schema v1

The migration is scheduled for Step 4. The schema below is the fixed contract for the
engine and the UI.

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
- Migration `v1` will create the complete schema above in Step 4.
- Applied migrations are never edited; corrections require a new migration.

## 7. Backup policy (planned Step 4, mandatory before generation)

WAL mode means copying only the `.db` file can miss committed pages still present in the WAL.
Every snapshot must therefore use SQLite's Online Backup API:

1. Serialise the operation through the single-writer queue.
2. Create `backups/` next to the tournament database.
3. Call `await database.backup(temporaryPath)`.
4. Open the backup read-only and run `PRAGMA quick_check`.
5. Atomically rename the temporary file to a timestamped, reason-tagged name.
6. Only after a verified snapshot start the mutation.
7. Abort the mutation if the snapshot fails.

Mandatory snapshots: round generation/regeneration, mass import, retroactive result changes,
backup restore and destructive operations.

## 8. Portability

- `.db` export uses the Online Backup API.
- `.json` export is a versioned document containing format, schema version, rulesets,
  entities and raw `_x2` values.
- JSON import validates everything and writes into a new database before it is opened.
- File writes use a temporary file plus atomic rename.

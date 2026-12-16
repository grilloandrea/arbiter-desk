# Tournament Rules and Engine Contract

## 1. Ruleset identifiers

ArbiterDesk does **not** claim full FIDE Dutch certification. Two explicit rulesets are
stored on every tournament:

- `pairing_ruleset = CUSTOM_WEIGHTED_SWISS_V1`
- `tiebreak_ruleset = SIMPLIFIED_C07_V1`

The Swiss engine follows FIDE C.04.1 principles (no rematch, score groups, colour balance,
pairing-allocated bye) and uses deterministic weighted Blossom matching. It does not
implement the full C.04.3 transposition/exchange sequence, the complete C1–C21 hierarchy or
MDP rules. Documentation and UI must describe it as a custom weighted Swiss system inspired
by FIDE C.04.1.

The tie-break engine implements the requested subset of FIDE C.07 with custom unplayed-round
handling. It is not a complete implementation of FIDE C.07 2026.

## 2. Score representation

All scores are integer half-points (`_x2`):

- game score `1-0.5-0`: win `2`, draw `1`, loss `0`;
- game score `3-1-0`: win `6`, draw `2`, loss `0`;
- match score `2-1-0`: win `4`, draw `2`, loss `0`;
- match score `3-1-0`: win `6`, draw `2`, loss `0`.

No standings or tie-break value may be accumulated as a floating-point number.

## 3. Initial ranking (TPN)

Rules available to the organiser:

1. FIDE Elo, fallback FSI Elo, then title category, then normalised name.
2. FSI Elo, fallback FIDE Elo.
3. FIDE-rated players before FSI-only/unrated players.
4. Manual drag-and-drop.
5. Deterministic shuffled order using a saved seed.

Title order: `GM > IM > FM > CM > M > CN > 1N > 2N > 3N > NC`.

For teams:

- roster order covers starters and reserves without a maximum;
- `average_elo` is computed from the first `boards_per_team` available players, or all
  available players if the roster is smaller;
- exact average comparison uses stored sum and count;
- `RankedTeam.averageElo` accepts fractional averages, while individual Elo values must be
  non-negative integers.

TPNs become immutable after round 1 is published. Late entrants receive the next available
TPN.

## 4. Availability, byes and forfeits

Before pairing round `R`, remove:

- withdrawn or inactive participants;
- participants whose `paused_rounds` contains `R`.

### Late entry

A Swiss late entrant added at round `R > 1` receives `REQUESTED_BYE` with zero points for
every round `1..R-1`. This preserves opponent history and Buchholz consistency. The zero award
is explicit and overrides the configured requested-bye mode, so a 0.5 mode cannot reward a late
entrant for rounds played before entry.

### Requested bye

An individual requested bye is worth `0` or `0.5` according to `bye_points_mode`. A team
requested bye is worth `0` or `0.5` match points and zero game points.

### Pairing-allocated bye

If the active pool is odd, the pairing-allocated bye is assigned before matching:

1. lowest score;
2. highest TPN (weakest) on equal score;
3. only participants who have never received a pairing-allocated bye or a forfeit win.

A participant who has received only a requested bye remains eligible. If no participant is
eligible, the engine returns `BYE_ELIGIBILITY_EXHAUSTED`; it never assigns a second bye
silently. A manual exception would have to be explicit and audited.

Values:

- individual: 1 point;
- team: 2 match points plus `boards_per_team / 2` game points.

These values remain fixed even when the `3-1-0` scoring scale is selected; this is a custom
profile rule and must be stated in the tournament regulations.

### Scheduled bye

Round-robin tournaments with an odd number of participants use a dummy participant. The
paired real participant receives `SCHEDULED_BYE`, worth zero points. It is distinct from the
Swiss pairing-allocated bye.

### Forfeit

Forfeits are converted according to the configured scoring scale. They never add colours to
the colour history and never count as over-the-board wins in `WIN` or `BWG`.

## 5. Swiss pairing

### Round 1

- Sort by TPN ascending.
- `S1 = [1 .. N/2]`, `S2 = [N/2+1 .. N]`.
- Pair `S1[i]` with `S2[i]`.
- Apply the configured initial colour with deterministic odd/even table alternation.

### Round 2 and later

- Group by score descending.
- Sort by TPN ascending inside each score group.
- Create initial `S1`/`S2` halves and allow downfloaters.
- Build a general weighted graph and solve maximum-cardinality, then minimum-cost perfect
  matching with deterministic weighted Blossom.
- Never use greedy or Hungarian matching on a general graph.
- Integer costs only; no `Infinity` or floating-point weights.
- Rematch edges are forbidden, not merely expensive.

Cost hierarchy, highest priority first:

1. rematch forbidden;
2. absolute colour incompatibility (legal pass removes the edge entirely);
3. score difference, then cross-score-group distance, then repeated float direction;
4. same-half (S1/S1 or S2/S2) pairing inside a score group;
5. colour preference strength;
6. deterministic lower-TPN lexicographic tie-break.

If no complete valid matching exists, the engine returns a structured error listing the
participants and constraints involved. There is no infinite retry and no silent extra bye.

Output ordering and table numbers must be identical for identical input and engine version.

## 6. Colour rules

`color_diff = whites - blacks`, based only on games actually played over the board. Byes,
requested byes and forfeits do not change colour history or colour difference.

Constraints in automatic pairing:

- `-2 <= color_diff <= +2`;
- no three consecutive games with the same colour;
- last-round exceptions are limited, explained and recorded as warnings when mathematically
  unavoidable.

Preferences:

- absolute: `|color_diff| >= 2`, or the last two played games had the same colour;
- strong: `|color_diff| == 1`;
- mild: `color_diff == 0`, alternate from the last played colour.

Tie-breaking between two otherwise equally preferred opponents: the participant who had the
opposing colour furthest back in time, then the lower TPN.

For teams, colour history belongs to the team. Home/away determines board colours:

- odd boards: Home team has White;
- even boards: Away team has Black.

Inverting a team match swaps home/away and therefore all board colours.

## 7. Team tournaments

- `boards_per_team` is any integer `>= 1`, with no maximum.
- Rosters include unlimited starters and reserves.
- In `PairingPair`, `whiteEntityId` represents the home team in team mode and
  `blackEntityId` the away team.
- `enforce_board_order = true` preserves relative roster order when selecting a formation.
  Example: roster `[1,2,3,4,5]`, player `2` rests and player `5` enters, boards are
  `[1,3,4,5]`.
- If board order is disabled, the organiser may freely assign the selected players.
- Missing players become forfeits on the affected boards; the entire match is not blocked.
- Match result is determined by comparing the two game-point totals:
  - greater total wins;
  - equal totals draw;
  - lower total loses.
  With the `1-0.5-0` scale this is equivalent to “more than half of the available board
  points”. This definition removes ambiguity for `3-1-0`.
- A match is worth 2/1/0 or 3/1/0 match points according to configuration.

## 8. Round robin

- Berger tables generated deterministically with fixed pivot `N`.
- Odd participant count: dummy bye, `SCHEDULED_BYE` worth zero.
- Single or double cycle.
- Double cycle reverses colours in the second cycle and swaps the final two rounds of the
  first cycle, following the FIDE Berger recommendation to reduce three consecutive equal
  colours.
- Every pair meets once per cycle and at most once in a round.

A late entrant after round 1 cannot preserve a canonical Berger schedule. The application
must not pretend otherwise: it supports withdrawals/forfeits and roster edits, but adding a
new participant requires an explicit schedule reset or a new tournament.

## 9. Standings and tie-breaks

The configured ordered list may contain:

1. `BH-C1` — Buchholz Cut 1.
2. `BH` — Buchholz total.
3. `SB` — Sonneborn-Berger.
4. `GP` — game points (team only).
5. `DE` — direct encounter when all tied participants have met.
6. `WIN` — over-the-board wins.
7. `BWG` — over-the-board wins with Black.

`SIMPLIFIED_C07_V1` implements exactly these criteria with the custom rules below. It is
**not** the complete FIDE C.07 2026 regulation and its `WIN` is not the FIDE 2026 `WIN`.

### Primary scores

- Individual: primary score = game points. `1-0.5-0` gives win 2, draw 1, loss 0 `_x2`;
  `3-1-0` gives win 6, draw 2, loss 0 `_x2`.
- Team: primary score = match points. `2-1-0` gives win 4, draw 2, loss 0 `_x2`;
  `3-1-0` gives win 6, draw 2, loss 0 `_x2`. Game points remain available for `GP`.
- Normal team match: board game points are summed per team, then match points are derived
  from the two game-point totals (greater total wins, equal total draws, lower total loses).
- A team match with any pending board awards no match points until all boards are decided.
  Completed board points are still visible in `GP` and in the live encounter ledger.
- Byes and match-level forfeits use the fixed awards documented in Section 4.
- A live standing uses the scores at the end of the last included round for every
  opponent-dependent value. It never mixes final-tournament scores into a partial snapshot.

### Exact units

- Primary scores, `BH`, `BH-C1`, `GP` and `DE` use integer half-points (`_x2`).
- Individual `SB` and team `EMGSB` use integer quarter-points (`_x4`). This is necessary
  because both factors are half-points and a draw can produce a quarter-point product, for
  example opponent `1.5` × own `0.5` = `0.75`. No floating-point value is ever accumulated.
- `WIN` and `BWG` are plain integer counts (`scale = 1`).
- Every reported tie-break value carries its `scale`, so the UI can format it without
  guessing.

### Criterion definitions

- `BH`: sum of the final primary scores of opponents faced. In a double round robin a repeated
  opponent contributes once per encounter.
- `BH-C1`: `BH` excluding exactly one lowest opponent contribution. Zero or one contribution
  gives zero.
- Individual `SB`: `sum(opponent final score × points scored against that opponent)`, stored in
  `_x4`. A draw therefore contributes half the opponent score; a loss contributes zero.
- Team `SB` (`EMGSB` profile): `sum(opponent final match points × game points scored against
  that opponent)`, stored in `_x4`.
- `GP`: total game points over all boards, including converted forfeits and the fixed
  `boards_per_team / 2` pairing-bye award.
- `DE`: mini-standings among the tied group. It is applicable only when every unordered pair
  in that group has at least one completed over-the-board encounter. The mini-table uses game
  points for individuals and match points for teams. Byes, virtual opponents and pending
  encounters do not count as meetings. If the condition fails, the criterion is skipped and
  the group passes unchanged to the next criterion.
- `WIN`: individual over-the-board game wins. For teams, match victories obtained on the
  table: the match must be won and the winning team must have at least one over-the-board
  board win. Pairing byes, requested byes, scheduled byes, match-level forfeits and
  forfeit-only board wins do not increment it.
- `BWG`: individual over-the-board wins with Black. For teams, the sum of the team's players'
  over-the-board Black wins; board colours follow the home/away parity rule. Forfeit wins do
  not increment it.

### Unplayed rounds and virtual opponents

For `BH`, `BH-C1` and `SB`, every match-level `PAIRING_BYE`, `REQUESTED_BYE`,
`SCHEDULED_BYE` and `FORFEIT` uses a virtual opponent whose final score equals the
participant's own final score. The result against that virtual opponent is consistent with the
points awarded in that round. An individual forfeit recorded as `1F-0F`, `0F-1F` or `0F-0F`
inside a normal match is treated as unplayed in the same way.

A team match that was actually played keeps its real opponent even when some boards are
forfeited. Only a match-level team bye or forfeit uses a virtual opponent. A pending result is
not a virtual opponent: the real opponent is counted, the pending points are zero, and the
encounter is flagged for debug/UI.

This is the deterministic `SIMPLIFIED_C07_V1` rule. It does not implement the complete
FIDE 2026 Article 16 score adjustments, limits or VUR categories.

### Ordering

- Apply tie-breaks in the configured JSON order, partitioning only the groups still tied.
- If a criterion is not applicable (for example `DE` with missing encounters, or `GP` in an
  individual tournament), do not replace it with zero; move to the next criterion.
- When the list is exhausted, keep remaining participants ex aequo. TPN is for stable display
  only and must not be presented as an additional tie-break.
- Buchholz is not recommended for round robin; selecting it manually produces a warning but
  still applies the criterion.
- The result exposes a deterministic trace of every grouping step and a contribution list for
  every participant, criterion and encounter.

## 10. Recalculation and reopening

Round states:

- `DRAFT`: editable, unpublished.
- `PUBLISHED`: visible, results editable.
- `COMPLETED`: all results present, locked.

Reopening a completed round returns it to `PUBLISHED`. Correcting a past result recomputes
all standings from source results; no incremental cache may become authoritative.

Future pairings are not silently regenerated. Their stored `input_hash` is compared with the
new canonical input and they are flagged as potentially stale. Regeneration is an explicit,
snapshotted, confirmed operation.

## 11. Implementation status

- Step 1: runtime, security, SQLite foundation, docs and tooling completed.
- Step 2: pairing engine completed under `src/core/pairing`, with unit and property tests.
- Step 3: standings and tie-break engine completed under `src/core/standings`, with unit and
  property tests.
- Step 4: SQLite migration, repositories, tournament/team/player services, secure IPC,
  dashboard/roster UI, CSV/XLSX import, backups and portability completed.
- Step 5: round manager, worker Swiss generation, editable drafts, warnings, team lineups,
  keyboard results, completion/reopening, stale detection and standings UI completed.
- Step 6: read-only projector window, scope-minimal refresh, native A4 PDF documents and
  quick filters completed.
- Step 7: electron-builder Windows packaging, unpacked native/worker resolution, offline
  packaged smoke, CI workflow, fictional demo import and portfolio documentation completed.

## 12. Step 2 engine implementation

The engine is pure TypeScript under `src/core`. It imports no Electron, SQLite, filesystem or
network module, and never calls `Math.random()`.

### Public modules

- `initialRanking.ts` — `rankPlayers`, `rankTeams`.
- `random.ts` — FNV-1a seed hash + Mulberry32 PRNG + deterministic Fisher–Yates.
- `validation.ts` — structured input validation.
- `availability.ts` — active pool, synthetic requested byes, pairing-bye selection.
- `colors.ts` — colour state, preferences, pair orientation, first-round colours.
- `matching.ts` — minimum-cost perfect matching wrapper around weighted Blossom.
- `swiss.ts` — `pairRound`, weighted Swiss engine and error mapping.
- `berger.ts` — deterministic Berger schedule, single and double cycle.
- `teamBoards.ts` — team averages, formations, board games, colour inversion.

### Pairing result contract

`pairRound` returns a discriminated union:

- `{ ok: true, result }` with pairs, pairing bye, requested byes, warnings and engine version;
- `{ ok: false, error }` with a code, participant ids and diagnostic details.

Error codes: `INVALID_INPUT`, `BYE_ELIGIBILITY_EXHAUSTED`, `NO_VALID_PAIRING`,
`MATCHING_FAILED`, `COST_OVERFLOW`.

Requested byes are synthetic awards. The persistence layer must insert the corresponding
`REQUESTED_BYE` matches/games when it consumes the result. Late-entry awards are emitted only
when `entryRound === currentRound`, so they are not duplicated on later rounds.

### Weighted Swiss details

- Round 1: TPN order, S1/S2 split, index pairing, first-round colour rule.
- Later rounds: score descending, TPN ascending, score groups with S1/S2 labels.
- All legal edges are built before matching. Rematches are omitted.
- Edges whose best orientation violates `|colorDiff| <= 2` or the no-three-in-a-row rule are
  omitted from the first matching pass.
- If the first pass has no perfect matching and this is the final round (and exceptions are
  enabled), a second pass includes colour-violating edges. Violation count is the highest
  priority in that pass, so the engine minimises the number of exceptions before quality.
- The matching wrapper converts costs to positive weights and invokes
  `edmonds-blossom` with `maxCardinality = true`. It checks symmetry, uniqueness, cardinality
  and edge validity before returning a result.
- Cost encoding is lexicographic using dynamic integer buckets: score gap, score-group gap,
  double-float penalty, same-half penalty, colour preference, lower-TPN tie. Costs are checked
  against `Number.MAX_SAFE_INTEGER`; the engine returns `COST_OVERFLOW` rather than silently
  saturating or using floating point.
- Table numbers are assigned after matching by score sum descending, then smallest TPN, then
  white id. The output is independent of the input array order.

This is **not** the FIDE Dutch C.04.3 transposition/exchange algorithm. S1/S2 and floaters are
encoded as weighted quality criteria rather than a full bracket-by-bracket Dutch search.

### Colour details

- History contains over-the-board games only; byes and forfeits must not be included.
- Preference strength: absolute 3, strong 2, mild 1, none 0.
- Pair orientation is chosen by fewest hard violations, then lowest preference penalty, then
  greatest colour recency, then lower white TPN.
- First round: higher TPN receives `initialColor` on odd tables and the opposite colour on even
  tables.
- Last-round exceptions are warnings named `COLOR_EXCEPTION`; no exception is possible outside
  the final round unless the caller modifies the ruleset.

### Team details

- `whiteEntityId` is the home team and `blackEntityId` the away team.
- Home has White on odd boards, away on even boards.
- `selectTeamFormation` chooses exactly `B` slots; missing slots become forfeits.
- With enforced order, a selected subset is sorted by `rosterOrder`; with free order, the
  organiser-supplied order is preserved.
- `invertTeamGames` swaps every board colour and mirrors decisive/forfeit results.
- Team pairing-byes award 2 match points plus `B / 2` game points, represented as
  `pointsX2 = 4`, `boardPointsX2 = B`.

### Berger details

- Highest slot is fixed; remaining slots rotate with step `m / 2` modulo `m - 1`, where `m` is
  the even slot count (a dummy is added for odd fields).
- Official golden fixtures cover 3/4, 5/6 and 7/8 players.
- Single cycle keeps the official round order.
- Double cycle swaps the final two rounds of the first cycle, then appends the same cycle with
  colours reversed.
- The generator supports any participant count and emits `SCHEDULED_BYE` with zero points.

### Known limits

- Weighted Blossom is O(n³) in the worst case; large fields should run in a worker in Step 5.
- Very large fields can exceed the safe integer cost range; this is reported explicitly.
- The matching library is isolated in `matching.ts` and validated against a brute-force oracle
  for small graphs.
- No FIDE Dutch certification, acceleration methods or full C.07 2026 behaviour is claimed.

## 13. Step 3 engine implementation

The standings engine is pure TypeScript under `src/core/standings`. It imports no Electron,
SQLite, filesystem or network module and never calls `Math.random()`.

### Public entry point

```ts
const outcome = calculateStandings(input, throughRound?);
```

- `input` contains `participants`, all `rounds` with their matches and results, and the
  scoring/tie-break configuration.
- `throughRound` is optional. When present, only rounds with `roundNumber <= throughRound`
  are evaluated; opponent scores are the scores at the end of the last included round.
- The function returns `{ ok: true, result }` or `{ ok: false, error }`.
- `result.rows` contains rank, display position, ex-aequo flag, primary score, game points,
  match points, encounter ledger, every configured tie-break value and its contributions.
- `result.trace` records the score grouping and every tie-break partition step.
- `result.warnings` is deduplicated and deterministically sorted.

### Modules

- `types.ts` — public input/output contracts.
- `scoring.ts` — game and match scales, board conversion, bye/forfeit awards.
- `validation.ts` — structural validation and live-round filtering.
- `ledger.ts` — per-participant encounter ledger rebuilt from source results.
- `tiebreaks.ts` — BH, BH-C1, SB, GP, DE, WIN and BWG.
- `ranking.ts` — ordered group partitioning and competition ranks.
- `standings.ts` — orchestration and warnings.

### Calculation order

1. Validate the configuration and every included round.
2. Build the encounter ledger and all primary scores from the recorded results.
3. Derive opponent-dependent values from those primary scores.
4. Apply the configured criteria in order, partitioning only tied groups.
5. Assign competition ranks and stable display positions.

No value is cached between calls. Correcting a result, a bye or an opponent in any historical
round and calling `calculateStandings` again recomputes every primary score, BH, BH-C1, SB,
DE, WIN and BWG from scratch, including all later rounds.

### Round and match contract

- Individual matches carry a single `result`; team matches carry `games`, one per board.
- A match with `byeType !== 'NONE'` derives its award from the tournament rules; stored totals
  are not trusted.
- An optional `requestedByePointsX2` overrides the configured requested-bye award. The round
  manager uses `0` for late-entry byes so a `0.5` requested-bye mode cannot reward them.
- Team board colours follow the home/away parity rule: odd boards have the home team with
  White, even boards have the away team with White. `BWG` and `WIN` use the same parity.
- A match-level forfeit requires `forfeitWinnerEntityId` when both entities are present.
- Unknown entities, duplicate participants in a round, duplicate tables, impossible bye/result
  combinations and invalid board data return a structured error.

### Interpretations fixed by this profile

- A team match with any pending board awards no match points; its completed game points are
  still reported.
- A team match that was actually played keeps its real opponent even when individual boards
  are forfeits.
- A double-forfeit board awards no points and produces a warning.
- Individual SB and team EMGSB are stored in exact integer quarter-points because two
  half-point factors can produce a quarter point. This is still integer arithmetic and avoids
  floating point entirely.
- `GP` in an individual tournament is skipped as non-applicable and reported with a warning;
  it is not converted to zero.
- `DE` uses only completed over-the-board encounters; byes, virtual opponents and pending
  encounters make the criterion non-applicable for that group.

### Known limits

- This is not the complete FIDE C.07 2026 regulation. The requested criteria (BH-C1, BH, SB,
  GP, DE, WIN and BWG) are implemented with the custom unplayed-round rule above.
- `WIN` is not the FIDE 2026 `WIN` definition; wins without play never increment it.
- No score cap, VUR category, rating-based adjustment or FIDE Article 16 table is applied.
- The engine is pure and deterministic. `calculateStandings` is recomputed in Main from source
  rows; the Swiss pairing engine runs in a worker thread.

## 14. Step 5 round manager implementation

The round manager orchestrates the pure engines. It never duplicates their pairing or scoring
logic: the Main service builds a plain snapshot, calls `pairRound` (Swiss) or
`generateBergerSchedule` (round robin), persists the result and asks the standings engine to
recompute the table from source rows.

### State machine

| State | Meaning | Allowed actions |
|---|---|---|
| `DRAFT` | Generated, unpublished | Edit pairings, invert colours, edit team lineups, regenerate, publish |
| `PUBLISHED` | Visible, results open | Enter/correct results, correct lineups with confirmation, complete, reopen not applicable |
| `COMPLETED` | No pending result | Reopen, correct lineups with confirmation |

Round 1 publication locks TPN and roster order. A `COMPLETED` round is reopened to
`PUBLISHED`; a `COMPLETED` tournament is reopened to `ACTIVE` when that happens.

### Generation

1. Require `ACTIVE`, a valid round number and no missing previous round.
2. Normally require the previous round `COMPLETED`. If it is `PUBLISHED`, the caller must pass
   an explicit confirmation; a `PREVIOUS_ROUND_NOT_COMPLETED` warning is persisted.
3. Rebuild the history from source results through round `R-1`: scores, colour history,
   opponents, last float direction, pairing-bye and forfeit-win flags, and entry round.
4. Compute a canonical `PairingInput` and its hash.
5. Take a verified `ROUND_GENERATION` snapshot. A failure aborts before any change.
6. Run the Swiss engine in a worker thread, or generate the Berger round in process.
7. Commit only if the tournament revision still matches the revision captured before the
   worker. Otherwise return `STALE_REVISION` and write nothing.
8. Insert/refresh the round as `DRAFT`, with `engine_version`, `input_hash`, matches, games and
   warnings, in one transaction, then broadcast.

Regenerating an existing draft replaces it. Regenerating a published/completed round requires
explicit destructive confirmation, destroys the results and returns the round to `DRAFT`.

### Swiss availability

- Inactive/withdrawn participants and paused rounds leave the active pool.
- A paused round creates a `REQUESTED_BYE` at 0 or 0.5 according to `bye_points_mode`.
- An odd active pool creates a `PAIRING_BYE` selected by the documented eligibility rule.
- A late entrant receives zero-point `REQUESTED_BYE` rows for every earlier round. Those rows
  are appended at the end of the historical round without deleting existing history.
- Entries without a stored match beyond their creation round are treated as late entrants.

### Round robin

- The schedule is regenerated deterministically from TPN and cycles.
- Day-one participants define the canonical schedule. A participant added after round 1 makes
  the schedule unreconstructable and is rejected with `ROUND_ROBIN_LATE_ENTRY`.
- Withdrawals and pauses keep the scheduled opponent and produce a `FORFEIT` match; if both
  sides are unavailable the match is a `NONE` match with `0F-0F` boards and zero points.
- An odd field uses a dummy and a `SCHEDULED_BYE` at zero points.

### Draft editing

- A full draft payload is validated structurally and replaced atomically.
- Blocking errors: empty payload, duplicate/invalid table, unknown entity, wrong entity type,
  duplicate entity, self-pairing, missing opponent, invalid bye shape, unavailable entity,
  paused entity in a normal pairing, missing available participant.
- Manual rematches and colour issues are allowed and persisted as non-blocking warnings.
- `saveDraftPairings` records the manual origin and preserves a team lineup when the same team
  remains in the draft. `invertMatch` swaps home/away, rebuilds all board colours and rewrites
  the warnings.
- Draft changes do not change the stored `input_hash`: the hash describes the engine input,
  not the manual output.
- UI editor **Modifica abbinamenti** is available only for a `DRAFT` round in an `ACTIVE`
  tournament. It edits all rows of the current draft: normal matches have Bianco/Casa and
  Nero/Ospite selects; bye rows have one participant select. Table numbers and bye types are
  immutable, no table is added/removed and no match is automatically converted to/from a bye.
- Editor options show only active, non-withdrawn participants whose `entryRound` is at most the
  current round and who are not paused for that round. For a `REQUESTED_BYE` row, only
  participants paused for that round are offered, because the backend structural contract
  requires that shape. Options always show TPN and name, never a UUID.
- Local validation before submit blocks missing match/bye selections, self-pairings, and a
  participant duplicated across tables or between a match and a bye, with Italian messages.
  Rematches and colour issues are deliberately not local blockers: the service persists them
  as warnings after saving. Backend validation remains authoritative.
- Saving sends every row (not only modified rows) to `rounds.savePairings`, preserving each
  `tableNumber` and `byeType`. On error the modal stays open with local edits and the Italian
  message; on success it closes, reloads the round, warnings and standings. Existing colour
  inversion and table drag-and-drop remain unchanged.

### Warnings

Warnings are persisted in `pairing_warnings` with a code, severity, entity list, table and
message. They are visible in the UI, can be acknowledged, and never block publication.

| Code | Meaning |
|---|---|
| `REMATCH` | A manual pairing repeats a previous opponent |
| `COLOR_THREE_IN_A_ROW` | Three consecutive equal colours after this round |
| `COLOR_DIFF_EXCEEDED` | Absolute colour difference exceeds 2 after this round |
| `DOUBLE_FLOAT` | Same float direction in consecutive rounds |
| `BYE_REPEATED` | A second pairing-allocated bye |
| `PAIRING_BYE_ASSIGNED` | Informational pairing-bye notice |
| `COLOR_EXCEPTION` | Last-round engine colour exception |
| `PREVIOUS_ROUND_NOT_COMPLETED` | Next round generated with an incomplete previous round |

### Team lineups

- A lineup has exactly `boards_per_team` slots; each slot is a player or a vacancy.
- Active roster players not paused for that round are selectable. Reserves are unlimited.
- With `enforce_board_order` the selected players are sorted by `roster_order`; with free order
  the organiser order is preserved. Drag-and-drop swaps slots in free order.
- A vacancy becomes `1F-0F`, `0F-1F` or `0F-0F`; the UI disables results that would award a
  win to a vacant side.
- Pre-publication lineup changes are ordinary edits. After publication they require explicit
  confirmation, take a snapshot and recompute the match. A changed board is reset to pending;
  an unchanged board keeps its result.

### Results and cached totals

- Individual: one result per match. Team: one result per board.
- A result save updates the game and recomputes `white/black_match_pts_x2` and
  `white/black_board_pts_x2` from the pure scoring helpers in the same transaction.
- The recomputed values are compared with the stored row; divergence raises
  `SCORE_CACHE_MISMATCH` (inside the save) or `cacheWarnings` (in the read model).
- A team match with pending boards has zero match points and its completed game points. A
  double forfeit match awards no points.
- `COMPLETED` is rejected while any board is `PENDING`.
- Keyboard entry uses `1` = 1–0, `2` or `=` = ½–½, `0` = 0–1 and `F` for a keyboardable forfeit
  picker. Arrow keys move the focus; a vacancy only accepts valid forfeits.

### Corrections, reopening and stale pairings

- Changing a result in a round that has any later round takes a
  `RETROACTIVE_CORRECTION` snapshot before the save.
- Standings are rebuilt from source rows; no cached tie-break value is authoritative.
- Reopening `COMPLETED -> PUBLISHED` takes another snapshot and reopens the tournament if it
  was `COMPLETED`.
- Future rounds are not regenerated automatically. `rounds.input_hash` is compared with the
  current canonical hash and the round is marked stale when it differs.
- Future regeneration is an explicit, confirmed, snapshotted operation.

### Worker and failure semantics

- `src/main/workers/pairingWorker.ts` receives one `PairingInput` and replies with the pure
  `PairingOutcome`.
- `WorkerPairingRunner` spawns a worker per pairing with a 60-second guard. A missing worker
  file falls back to the same pure function in process (useful for unit tests and source
  layout). A worker error aborts generation without a mutation.
- `TournamentSession.snapshotAndMutate` performs a snapshot and a guarded mutation in one queue
  slot; `mutateGuarded` rejects a stale revision after an asynchronous worker step. Every round
  mutation is guarded by the revision read at the start, so a concurrent change returns
  `STALE_REVISION` instead of overwriting newer data.

### Known limits

- The worker must be outside or unpacked from an asar archive in the packaged app.
- `round:getState` recomputes canonical hashes and standings on demand; stale detection is
  O(rounds²) for very large tournaments.
- This is a practical round manager, not a FIDE Dutch C.04.3 transposition engine or a full
  C.07 2026 calculation.

## 15. Projector and print/PDF rules (Step 6)

### Projector read model

- The projector is a separate read-only `BrowserWindow` (`PROJECTOR` role). Main rejects
  every mutation and every admin projector control call from that sender with `FORBIDDEN`.
- The Admin selects view (`PAIRINGS`/`STANDINGS`), round and standings quick filter. A null
  round means the latest generated round. Pairings show that round; standings include only
  non-DRAFT rounds up to the selected round.
- Opening or reloading always fetches a complete snapshot. `visibilitychange` also requests a
  full resync. Committed `tournament:updated` events are compared by `tournamentId`/`revision`:
  stale events are ignored, backup/export events are ignored, scope-mapped changes reload only
  the needed sections and restore/close triggers a full reload.
- Quick filters never alter the official standings calculation. Filtered rows retain the
  official absolute rank/position and tie-break values; a sequential `filterPosition` is shown
  separately.
- Long lists are virtualised without imposing limits. Data refresh preserves scroll position;
  scroll resets only when the Admin changes the selection. Optional auto-scroll pauses on
  pointer hover, wheel, touch, pointer-down or keyboard interaction and is disabled under
  `prefers-reduced-motion`.
- Theme, auto-scroll speed, view/round/filter, selected display, fullscreen and window bounds
  are stored in `userData/projector.json`. The default display is a connected secondary screen
  when present; the window remains movable and supports F11 fullscreen / Escape exit.

### Quick filters

- `category_reference_year` is the reference year. Age is
  `category_reference_year - birth_year`; missing birth year or reference year excludes the
  participant from Under/Over results.
- `UNDER N` selects `age <= N` (FIDE-style year categories); `OVER N` selects `age >= N`.
- `FEMALE` selects `gender = 'F'`. `ELO_BAND` compares `eloMin <= Elo <= eloMax` using the Elo
  FIDE if positive, otherwise Elo FSI (or the team average Elo for team standings).
- Team standings only support `ALL` and `ELO_BAND`; individual gender/birth filters do not
  apply to team participants. Roster filters always apply to players (also in team mode).
- Age-band labels for the roster are U8/U10/U12/U14/U16/U18/U20, Senior (<50), Over 50 and
  Over 65.

### PDF documents

- Every document is built once from a consistent database read and paginated in pure code.
  The hidden `PRINT` window receives the immutable model and never listens to tournament
  updates; an in-flight PDF cannot change mid-page.
- A4 portrait for roster, pairings, score sheets and standings; A4 landscape for crosstables.
  CSS `@page`, 10 mm margins, controlled page breaks, repeated per-page document headers and
  footers, `print-color-adjust: exact`, local bundled fonts and tagged PDF output.
- Print pagination: roster/standings 16 rows per page; pairings split by weighted line units
  without splitting a team match; score sheets follow card height (8 individual cards per
  sheet, team cards sized by board count with at least one card per sheet); crosstable is
  chunked by columns (18) and rows (14) per sheet, repeating row labels and rotated headers.
- Renderer waits for `document.fonts.ready` and layout frames, then reports overflow pages;
  Main refuses to export with `PRINT_LAYOUT_OVERFLOW` instead of silently clipping content.
- Lista iscritti: TPN, name, title/category, federation, displayed Elo (FIDE then FSI
  fallback), team/club and age band. Team mode lists players grouped by team TPN/roster order.
- Abbinamenti del turno: table, White/Black or Home/Away and every board for team matches,
  including all entries of the selected round (DRAFT included if explicitly printed).
- Segnapunti: dashed cut-out cards with tournament, round, table, participants,
  signatures and blank result boxes; stored results are not included in the model or
  prefilled.
- Classifica: official position (ex aequo marker) and primary score, GP,
  V/P/S and all configured tie-break columns; filtered output shows absolute position plus
  filter position and states that the official ranking is unchanged.
- Tabellone incrociato: results from the row participant's point of view, round number and
  colour label (W/B for individual, HOME/AWAY for teams) on every available encounter; double
  rounds show both encounters; team cells also show match points and board points; pending
  encounters show `–`.
- PDF saving uses a native save dialog, a temporary file in the destination directory and
  atomic rename. Test/PDF artifacts stay in the OS temp directory and are removed after smoke
  tests.

### Step 6 known limits

- The projector recomputes the selected read model in Main on each reload (no persistent
  read-model cache) and virtualises rows only by estimated row height; very long team match
  rows reserve extra height per board.
- Auto-scroll loops from the bottom back to the top after a short pause and is intentionally
  disabled when `prefers-reduced-motion: reduce` is active; this is reported in the footer.
- PDF/A archival compliance is not claimed; generated PDFs are standard tagged PDFs from
  Chromium `printToPDF` with embedded local fonts.
- Native save dialogs and real second-monitor fullscreen behavior still require a manual
  desktop check on the target machine; the automated smoke verifies the main IPC role guard,
  runtime projection updates, persisted bounds/preferences and PDF generation. Step 7's
  `smoke:packaged` additionally drives real native Save/Open dialogs through Win32 activation
  with clipboard/SendKeys and verifies packaged projector/print pages loaded from the
  asar/unpacked bundle.

## 16. Packaging and offline runtime rules (Step 7)

- Release builds target Windows x64 with electron-builder: per-user NSIS installer and portable
  executable, unsigned, `publish: null` / `--publish never`, no auto-updater dependency or
  update service. Product name `ArbiterDesk`, app id `com.arbiterdesk.app`, local icon
  `resources/icon.ico` (no remote assets).
- `asarUnpack` keeps `node_modules/better-sqlite3/**`, all `*.node` binaries,
  `node_modules/edmonds-blossom/**`, `out/main/workers/**` and `out/main/chunks/**` outside
  `app.asar`. Main explicitly resolves the unpacked Node-API prebuild for `better-sqlite3`
  and the unpacked worker path for `worker_threads`; migrations and renderer assets are loaded
  from the packaged bundle with no runtime dependency on source/asar paths.
- Writable state never lives in the installation folder or asar: tournament files and
  `backups/` are user-chosen; `preferences.json` and `projector.json` live in userData
  (`%APPDATA%\ArbiterDesk`). `release/`, `dist/`, `out/`, databases, WAL/SHM and backups stay
  git-ignored and are never committed.
- Production CSP stays `connect-src 'none'`; the app launches with no network. `npm run
  smoke:packaged` runs the packaged executable with hostname resolution disabled, dead HTTP(S)
  proxy variables, temporary userData and native Save/Open dialogs; it asserts no
  `ERR_FILE_NOT_FOUND`, no native ABI mismatch, no HTTP(S) requests and zero renderer errors
  while exercising individual/team tournaments, reserves/inversion, projector, PDF/JSON,
  backup/restore, historical reopen and restart persistence.
- `npm run dist` = `npm run rebuild && npm run build && electron-builder --win --publish never`.
  `npm run rebuild` prepares/verifies the Electron ABI; if Node ever rebuilds the module for
  its own ABI (`npm run rebuild:node`), run `npm run rebuild` before Electron/dist. CI
  (`.github/workflows/ci.yml`) runs on Windows with read-only permissions and uploads
  installer/portable as workflow artifacts only — never a GitHub Release and never secrets.

### Step 7 known limits

- Builds are unsigned; Windows SmartScreen may warn. Signing certificates/CI signing are out of
  scope and no release is published automatically.
- The packaged smoke runs against `release/win-unpacked/ArbiterDesk.exe`; the NSIS installer
  wizard, portable one-file launch, physical second monitor fullscreen and manual PDF visual
  inspection remain manual desktop checks. The artifacts are generated by `npm run dist` but
  not committed to Git.
- `xlsx@0.18.5` retains its npm audit advisory (see main known issues); no FIDE rating
  download exists by design (100% offline); round-robin late entry remains rejected rather
  than non-canonical; weighted Blossom remains O(n³) worst-case with a worker timeout.
- `CUSTOM_WEIGHTED_SWISS_V1` is inspired by C.04.1, not certified Dutch C.04.3;
  `SIMPLIFIED_C07_V1` implements BH-C1/BH/SB/EMGSB/GP/DE/WIN/BWG with custom unplayed/WIN
  rules, not complete C.07 2026. No FIDE/FSI certification is claimed.

## 17. Backup deletion and recent-list rules (CRUD audit)

- Backups remain ordinary `arbiterdesk-*.db` files inside the tournament's `backups/`
  directory. Manual deletion is an explicit administrator action and never changes the active
  tournament database, its revision, its results or its snapshots.
- Before deleting, Main validates the plain file name (no paths/separators), enforces the
  `arbiterdesk-*.db` prefix/suffix, resolves it strictly inside `backups/`, requires an existing
  regular file, and refuses any path equal to the active database. Traversal, foreign files,
  directories and missing files are rejected without deleting anything and without broadcasting.
- Only the selected backup and its own `-wal`/`-shm` sidecars are removed. Other backups and
  unrelated files in `backups/` are untouched.
- `tournament:updated` with scope `BACKUP` and reason `BACKUP_DELETED` is emitted only after the
  deletion succeeds; a failed attempt emits no event. The projector ignores `BACKUP` events.
- Removing an entry from the recent-tournaments list is a preferences-only operation: it
  atomically rewrites `preferences.json`, preserves other entries and last directories, and
  never opens, renames or deletes the tournament file. It remains available for missing files.

## 18. Activity log visibility rules (CRUD audit)

- `audit_log` is append-only in the tournament file: one row is inserted per committed
  mutation with the new revision, action, entity reference, payload and timestamp. No IPC
  channel, service or UI action may update or delete an audit row or create an audit entry
  outside a transaction.
- The Admin can inspect the log through the read-only **Attività** tab (`audit:list`,
  ADMIN-only). Reading uses `session.read`, does not change tournament data/revision, does not
  append an audit entry and does not broadcast `tournament:updated`.
- Entries are listed newest first (descending revision); a page defaults to 50 entries
  (`limit` validated 1..200) and navigation by `offset` reaches every row. `total` reports the
  complete count for the open tournament.
- `payload_json` is deserialized defensively; malformed or missing JSON becomes `null` instead
  of breaking the page. The UI must not show UUIDs, raw action codes or raw payload JSON in the
  main row: it uses Italian action labels, snapshot-resolved player/team names and safe
  round/table contexts, with technical identifiers and payload confined to a `<details>`
  element. Unknown actions/entities use neutral Italian fallbacks.
- The projector and print roles cannot read the activity log; any `audit:list` call from
  `PROJECTOR`, `PRINT` or an untrusted sender is rejected with `FORBIDDEN`.

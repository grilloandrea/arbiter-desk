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
every round `1..R-1`. This preserves opponent history and Buchholz consistency.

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

Ordered list configured per tournament:

1. `BH-C1` — Buchholz Cut 1.
2. `BH` — Buchholz total.
3. `SB` — Sonneborn-Berger.
4. `GP` — game points (team only).
5. `DE` — direct encounter when all tied participants have met.
6. `WIN` — over-the-board wins.
7. `BWG` — over-the-board wins with Black.

Detailed definitions:

- `BH`: sum of final scores of opponents faced.
- `BH-C1`: `BH` excluding the lowest opponent contribution; zero or one contribution gives
  zero.
- Individual `SB`: for each opponent, opponent final score multiplied by points scored
  against that opponent. A draw therefore contributes half the opponent score.
- Team `SB` (`EMGSB` profile): opponent final match points multiplied by game points scored
  against that opponent.
- `GP`: total game points over all boards.
- `DE`: mini-standings among the tied group, only if every participant in the group has
  faced every other. For teams, the mini-standings use match points.
- `WIN`: wins actually obtained over the board. Pairing byes, requested byes, scheduled byes
  and forfeit wins do not increment it.
- `BWG`: individual games won with Black over the board; for teams, the sum of individual
  Black wins.

FIDE C.07 2026 has a richer definition of `WIN` that can include wins without play. This
application explicitly uses the custom rule above.

### Unplayed rounds and virtual opponents

For `BH`, `BH-C1` and `SB`, each `PAIRING_BYE`, `REQUESTED_BYE`, `SCHEDULED_BYE` and
`FORFEIT` uses a virtual opponent whose final score equals the participant's own final
score. The result against that virtual opponent is consistent with the points awarded in
that round.

This is the deterministic `SIMPLIFIED_C07_V1` rule. It does not implement the complete
FIDE 2026 Article 16 score adjustments, limits or VUR categories.

### Ordering

- Apply tie-breaks in configured order, partitioning only the groups still tied.
- If a criterion is not applicable (for example `DE` with missing encounters), do not replace
  it with zero; move to the next criterion.
- When the list is exhausted, keep remaining participants ex aequo. TPN is for stable display
  only and must not be presented as an additional tie-break.
- Buchholz is not recommended for round robin; selecting it manually produces a warning.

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
- Step 3: standings and tie-break engine and tests.
- Step 4–7: persistence, operational UI, projector/print and packaging.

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

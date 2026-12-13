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
- exact average comparison uses stored sum and count.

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
2. absolute colour incompatibility;
3. score difference, cross-bracket pairing and double floating;
4. colour preference strength;
5. deterministic lexicographic tie-break.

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

- Step 1: rules documented, no pairing or standings code yet.
- Step 2: pairing engine and tests.
- Step 3: standings and tie-break engine and tests.
- Step 4–7: persistence, operational UI, projector/print and packaging.

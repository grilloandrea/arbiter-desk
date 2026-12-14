# ArbiterDesk

Offline-first desktop application for individual and team chess tournaments.

> **Status: Step 6 of 7 — projector and PDF/print.** The runtime, secure IPC bridge,
> SQLite migration, pure pairing/standings engines, dashboard, roster management, import,
> backups, portability, the operational round flow, the read-only synchronized projector
> and native A4 PDF documents are in place. Packaging is implemented in Step 7.

## Why

Tournament halls often have no reliable Internet connection. ArbiterDesk is designed to run
entirely from the local machine: no accounts, no cloud, no remote fonts, no telemetry and no
automatic updates.

## Engine highlights

- Deterministic initial ranking: FIDE→FSI, FSI→FIDE, FIDE-first, manual and seeded random.
- Swiss pairing with score groups, S1/S2 labels, floater costs and weighted Blossom matching.
- Hard no-rematch rule and colour constraints (`|colorDiff| <= 2`, no three in a row).
- Pairing-allocated byes, requested byes, late entrants and paused rounds.
- Berger round robin, single and double cycle, arbitrary field size.
- Unlimited team boards with reserve-aware formations and board-colour inversion.
- Live and final individual/team standings with BH-C1, BH, SB, GP, DE, WIN and BWG.
- Deterministic virtual opponents for byes and forfeits and full cascade recalculation after
  any historical correction.
- Exact integer scores (`_x2`, and `_x4` for Sonneborn-Berger) with no floating point.
- SQLite schema v1 with migrations, revision counters, audit log and single-writer session.
- Dashboard, player/team CRUD, unlimited rosters and drag-and-drop TPN/roster order.
- Local CSV/XLSX import with header mapping, preview, duplicate strategy and row reports.
- Verified online backups, restore, rotation and versioned JSON/database portability.
- Operational round manager: verified generation snapshots, worker-based Swiss pairing,
  editable drafts, persistent non-blocking warnings, colour inversion, team lineups,
  keyboard result entry, round completion/reopening and automatic stale-pairing detection.
- Read-only projector window: separate `PROJECTOR` role, synchronous full snapshot on
  open/reload, scope-minimal event refresh, virtualised long lists, high-contrast dark/light
  themes, persisted screen/bounds, optional reduced-motion-aware auto-scroll.
- Native A4 PDF documents through Electron `printToPDF`: roster, round pairings, blank
  cut-out score sheets, final standings with quick filters and landscape crosstable
  (individual and teams, double rounds, colours/rounds), with repeated headers, page breaks,
  local font embedding, selectable text and temp-file atomic saves.
- Pure TypeScript core with Vitest unit tests, fast-check properties and integration tests
  on temporary SQLite files.

## Stack

- Electron + electron-vite + TypeScript strict
- React 18 + Tailwind CSS + Lucide icons
- Local fonts: `@fontsource/inter`, `@fontsource/jetbrains-mono`
- SQLite via `better-sqlite3` in the Main process
- Vitest + fast-check for pure engine tests and integration tests
- Weighted Blossom matching via `edmonds-blossom`
- Local `papaparse` and `xlsx` for CSV/XLSX import
- Native PDF printing through Electron `printToPDF` and a hidden local print window

## Quick start

Requirements: Node.js 22.12+, npm, Git and — for a source rebuild of the native module — the
platform C++ build tools supported by `@electron/rebuild`.

```bash
npm install
npm run rebuild
npm run dev
```

## Commands

```bash
npm run dev            # Electron + Vite development
npm run typecheck      # strict TypeScript checks
npm test               # Vitest
npm run build          # production bundles
npm run rebuild        # source rebuild when possible; verified N-API fallback
npm run rebuild:source # force @electron/rebuild (requires C++ build tools)
npm run rebuild:node   # better-sqlite3 for local Node
npm run smoke:main     # SQLite smoke test using Electron's ABI
npm run smoke:rounds   # full round-manager integration flow
npm run smoke:step6    # projector runtime sync/security and all PDF exports
```

`better-sqlite3` 13 ships ABI-stable Node-API prebuilds. `npm run rebuild` still attempts a
source rebuild through `@electron/rebuild`, then verifies the prebuilt binary under Electron
if the C++ toolchain is unavailable. See `docs/testing.md` for the full workflow.

## Architecture and rules

- [`docs/architecture.md`](docs/architecture.md)
- [`docs/database.md`](docs/database.md)
- [`docs/ipc.md`](docs/ipc.md)
- [`docs/rules.md`](docs/rules.md)
- [`docs/testing.md`](docs/testing.md)
- [`AGENTS.md`](AGENTS.md)

## Regulatory scope

The project uses two explicit, versioned rulesets:

- `CUSTOM_WEIGHTED_SWISS_V1` — a deterministic weighted Swiss system inspired by FIDE C.04.1,
  not a certified implementation of FIDE Dutch C.04.3.
- `SIMPLIFIED_C07_V1` — the requested BH-C1, BH, SB, GP, DE, WIN and BWG criteria with custom
  unplayed-round handling, not the complete FIDE C.07 2026 regulation.

No code or asset from Vega/VegaTeam is used. ArbiterDesk is an independent project.

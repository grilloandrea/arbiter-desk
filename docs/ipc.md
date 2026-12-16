# IPC Contract

## 1. Principles

- The renderer never imports Electron, Node, `ipcRenderer`, SQLite or filesystem modules.
- Every privileged call goes through the typed `window.arbiterDesk` bridge exposed by the preload
  script.
- The Main process validates every DTO before touching a service or a database.
- The Main process checks the sender identity and role. Mutating channels accept only an
  `ADMIN` window; the projector window is `PROJECTOR` and read-only, and the hidden print
  window is `PRINT` with access only to the document hand-off channels. A mutation or
  projector-control call from a `PROJECTOR` window returns `FORBIDDEN` before reaching any
  service.
- No channel accepts a filesystem path from the renderer. Files are chosen and written through
  native dialogs in Main.
- Every mutation is serialised through the single-writer tournament queue, commits in one
  transaction, increments `tournaments.revision`, appends `audit_log`, and only then broadcasts
  `tournament:updated`.
- The renderer treats its state as a read model: on an event it invalidates and re-reads the
  snapshot instead of keeping an independent mutable copy.

## 2. Channels

| Channel | Direction | Role | Payload | Result |
|---|---|---|---|---|
| `app:health` | invoke | trusted | — | `HealthInfo` |
| `preferences:get` | invoke | trusted | — | `IpcResponse<AppPreferences>` |
| `preferences:removeRecent` | invoke | admin | `recentId` | `IpcResponse<RemoveRecentResult>` |
| `tournament:create` | invoke | admin | `TournamentSettingsInput` | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:openDialog` | invoke | admin | — | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:openRecent` | invoke | admin | `recentId` | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:readSettings` | invoke | trusted | `recentId` | `IpcResponse<TournamentSettingsInput>` |
| `tournament:close` | invoke | admin | — | `IpcResponse<CloseResult>` |
| `tournament:getSnapshot` | invoke | trusted | — | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:updateSettings` | invoke | admin | `TournamentSettingsInput` | `IpcResponse<MutationResult>` |
| `tournament:setStatus` | invoke | admin | `SETUP \| ACTIVE \| COMPLETED` | `IpcResponse<MutationResult>` |
| `audit:list` | invoke | admin | `AuditListRequest` | `IpcResponse<AuditListResult>` |
| `player:create` | invoke | admin | `PlayerDraft` | `IpcResponse<MutationResult>` |
| `player:update` | invoke | admin | `PlayerUpdateInput` | `IpcResponse<MutationResult>` |
| `player:delete` | invoke | admin | `playerId` | `IpcResponse<MutationResult>` |
| `player:reorder` | invoke | admin | `ReorderInput` | `IpcResponse<MutationResult>` |
| `player:transfer` | invoke | admin | `TransferPlayerInput` | `IpcResponse<MutationResult>` |
| `team:create` | invoke | admin | `TeamDraft` | `IpcResponse<MutationResult>` |
| `team:update` | invoke | admin | `TeamUpdateInput` | `IpcResponse<MutationResult>` |
| `team:delete` | invoke | admin | `teamId` | `IpcResponse<MutationResult>` |
| `team:reorder` | invoke | admin | `orderedIds` | `IpcResponse<MutationResult>` |
| `round:getState` | invoke | trusted | `RoundStateRequest` | `IpcResponse<RoundManagerState>` |
| `round:generate` | invoke | admin | `GenerateRoundInput` | `IpcResponse<MutationResult>` |
| `round:savePairings` | invoke | admin | `SaveDraftPairingsInput` | `IpcResponse<MutationResult>` |
| `round:invertMatch` | invoke | admin | `InvertMatchInput` | `IpcResponse<MutationResult>` |
| `round:publish` | invoke | admin | `roundNumber` | `IpcResponse<MutationResult>` |
| `round:complete` | invoke | admin | `roundNumber` | `IpcResponse<MutationResult>` |
| `round:reopen` | invoke | admin | `roundNumber` | `IpcResponse<MutationResult>` |
| `round:enterResult` | invoke | admin | `RoundResultInput` | `IpcResponse<MutationResult>` |
| `round:enterBoardResult` | invoke | admin | `BoardResultInput` | `IpcResponse<MutationResult>` |
| `round:matchForfeit` | invoke | admin | `MatchForfeitInput` | `IpcResponse<MutationResult>` |
| `round:saveLineups` | invoke | admin | `SaveLineupsInput` | `IpcResponse<MutationResult>` |
| `round:acknowledgeWarning` | invoke | admin | `AcknowledgeWarningInput` | `IpcResponse<MutationResult>` |
| `round:setAvailability` | invoke | admin | `AvailabilityInput` | `IpcResponse<MutationResult>` |
| `import:analyze` | invoke | admin | — (native dialog) | `IpcResponse<ImportAnalysis \| null>` |
| `import:commit` | invoke | admin | `ImportCommitRequest` | `IpcResponse<ImportReport>` |
| `backup:create` | invoke | admin | `CreateBackupInput` | `IpcResponse<BackupFile>` |
| `backup:list` | invoke | trusted | — | `IpcResponse<BackupFile[]>` |
| `backup:restore` | invoke | admin | `fileName` | `IpcResponse<TournamentSnapshot>` |
| `backup:delete` | invoke | admin | `fileName` | `IpcResponse<DeleteBackupResult>` |
| `files:exportDatabase` | invoke | admin | — (native dialog) | `IpcResponse<ExportResult \| null>` |
| `files:importDatabase` | invoke | admin | — (native dialogs) | `IpcResponse<TournamentSnapshot \| null>` |
| `files:exportJson` | invoke | admin | — (native dialog) | `IpcResponse<ExportResult \| null>` |
| `files:importJson` | invoke | admin | — (native dialogs) | `IpcResponse<TournamentSnapshot \| null>` |
| `projector:open` | invoke | admin | — | `IpcResponse<ProjectorAdminState>` |
| `projector:close` | invoke | admin | — | `IpcResponse<ProjectorAdminState>` |
| `projector:getAdminState` | invoke | admin | — | `IpcResponse<ProjectorAdminState>` |
| `projector:update` | invoke | admin | `ProjectorUpdateInput` | `IpcResponse<ProjectorAdminState>` |
| `projector:getSnapshot` | invoke | trusted (ADMIN/PROJECTOR) | `ProjectorSnapshotRequest` | `IpcResponse<ProjectorSnapshot>` |
| `projector:updated` | event | ADMIN/PROJECTOR | `ProjectorUpdatedEvent` | — |
| `print:exportPdf` | invoke | admin | `PrintRequest` | `IpcResponse<PdfExportResult \| null>` |
| `print:getDocument` | invoke | PRINT only | — | `IpcResponse<PrintDocument>` |
| `print:ready` | invoke | PRINT only | `PrintReadyDiagnostics?` | `IpcResponse<boolean>` |
| `tournament:updated` | event | trusted receivers | `TournamentUpdatedEvent` | — |

`app:health` returns `HealthInfo` including `appVersion`, runtime versions, `platform`,
`offline: true`, `packaged`, `nativeModulePath` (the resolved `better-sqlite3` prebuild, from
`resources/app.asar.unpacked` in packaged builds) and `pairingWorkerPath` (also unpacked in
packaged builds). These fields are diagnostics only; no channel accepts a path or command from
the renderer.

## 3. Event payload

```ts
interface TournamentUpdatedEvent {
  tournamentId: string;
  revision: number;
  scope:
    | 'TOURNAMENT'
    | 'SETTINGS'
    | 'STATUS'
    | 'PLAYERS'
    | 'TEAMS'
    | 'ROUNDS'
    | 'IMPORT'
    | 'BACKUP'
    | 'RESTORE'
    | 'EXPORT';
  reason: string;
  roundNumber?: number;
}
```

The event is sent after commit to every trusted window. The admin renderer calls
`tournament.getSnapshot()` and `preferences.get()` again. The projector compares
`tournamentId`/`revision` and reloads only the affected read-model scopes through
`projector:getSnapshot({ scopes })`; a stale response is ignored. `BACKUP` and `EXPORT`
events are ignored by the projector. `RESTORE` or a `TOURNAMENT`/`CLOSED` event triggers a
full snapshot reload.

### Projector channels and window role

`projector:open` creates the second `BrowserWindow` (`projector.html`) with a dedicated
read-only preload (`window.arbiterProjector`) and registers it as `PROJECTOR`. Its only IPC
methods are `getSnapshot`, `onTournamentUpdated` and `onProjectorUpdated`; it has no edit
control and no `window.arbiterDesk` bridge. Main rejects any mutating channel or
`projector:update` call from that sender with `FORBIDDEN`.

`ProjectorUpdateInput` is controlled by Admin and persisted in `userData/projector.json`
together with screen/bounds and display preferences:

```ts
ProjectorUpdateInput = {
  view?: 'PAIRINGS' | 'STANDINGS';
  roundNumber?: number | null; // null = latest generated round
  filter?: PrintFilter;
  theme?: 'dark' | 'light';
  autoScroll?: boolean;
  autoScrollSpeed?: number; // 4..300 px/s
  fullscreen?: boolean;
  displayId?: number | null; // null = secondary display when present
};
```

`projector:getSnapshot` accepts `{ scopes?: ('TOURNAMENT'|'PAIRINGS'|'STANDINGS')[] }`.
Without scopes it returns a complete snapshot (tournament, round list, pairings of the
selected round, standings through the selected round and the current public state). With
scopes it returns the revision/state plus only the requested data sections. On open/reload
the projector always requests the full snapshot. The selected round drives pairings and
the standings cutoff; quick filters preserve the official absolute rank and add a
sequential filter position. The projector virtualises long pairing/standings lists,
supports reduced-motion, pauses auto-scroll on interaction and applies no data-driven
scroll reset.

### PDF/print channels and window role

Admin calls `print:exportPdf` with a `PrintRequest`:

```ts
PrintRequest = {
  kind: 'ROSTER' | 'PAIRINGS' | 'SCORESHEETS' | 'STANDINGS' | 'CROSSTABLE';
  roundNumber?: number | null; // pairings/score sheets; null = latest round
  filter?: PrintFilter;
};

PrintFilter =
  | { kind: 'ALL' }
  | { kind: 'FEMALE' }
  | { kind: 'UNDER'; ageLimit: number }
  | { kind: 'OVER'; ageLimit: number }
  | { kind: 'ELO_BAND'; eloMin?: number | null; eloMax?: number | null };
```

Main reads one consistent database snapshot, builds an immutable print model (paginated
A4 documents) and opens a hidden `print.html` window registered as `PRINT`. The window calls
`print:getDocument` once, renders the document with local fonts, waits for
`document.fonts.ready` and layout frames, then calls `print:ready` with layout overflow
diagnostics. Main rejects `PRINT_LAYOUT_OVERFLOW` if any A4 sheet overflows, calls
`webContents.printToPDF` (`printBackground`, `A4`, landscape for crosstable, tagged PDF,
CSS page size) and writes the result through a temporary file plus atomic rename chosen by
the native save dialog. The print window never subscribes to `tournament:updated`, so
concurrent tournament changes cannot alter an in-flight PDF. A `PRINT` sender is refused on
all non-print channels; a non-`PRINT` sender is refused on `print:getDocument`/`print:ready`.

## 4. Round manager flow

`round:getState` returns a complete serialisable read model:

- `RoundOverview[]` with status, table count, pending boards and `stale`;
- `detail` for the requested round (or the suggested round) with matches, boards, cached
  points, warnings and manual flags;
- live `standings` through the last published/completed round;
- participants with TPN, roster order, availability, entry round and score;
- `cacheWarnings` when a stored match total differs from a fresh source calculation;
- `suggestedRoundNumber` and the effective round count (Berger schedule length for round
  robin).

Mutation DTOs:

```ts
GenerateRoundInput = {
  roundNumber: number;
  regenerate?: boolean;
  confirmPendingPrevious?: boolean;
  confirmDestructive?: boolean;
};

SaveDraftPairingsInput = {
  roundNumber: number;
  pairings: {
    tableNumber: number;
    whiteEntityId: string;
    blackEntityId: string | null;
    byeType: 'NONE' | 'PAIRING_BYE' | 'REQUESTED_BYE' | 'FORFEIT' | 'SCHEDULED_BYE';
  }[];
};

RoundResultInput = { roundNumber; tableNumber; result: GameResult };
BoardResultInput = { roundNumber; tableNumber; boardNumber; result: GameResult };
MatchForfeitInput = { roundNumber; tableNumber; winnerEntityId: string | null };
SaveLineupsInput = {
  roundNumber; tableNumber;
  homePlayerIds: (string | null)[];
  awayPlayerIds: (string | null)[];
  confirmCorrection?: boolean;
};
AvailabilityInput = {
  entityId: string;
  action: 'PAUSE_ROUND' | 'UNPAUSE_ROUND' | 'WITHDRAW' | 'REACTIVATE';
  roundNumber?: number;
};
```

Generation sequence:

1. Main validates the DTO and the sender role.
2. `RoundService` loads the current read model and rebuilds the pure pairing input.
3. A verified `ROUND_GENERATION` snapshot is created.
4. The Swiss engine runs in `worker_threads`; Berger runs in process.
5. The result is committed only if the tournament revision is unchanged; otherwise
   `STALE_REVISION` is returned and nothing is written.
6. The transaction stores the round, matches, games, cached points and warnings, increments the
   revision, appends audit and broadcasts `scope: 'ROUNDS'`.

Retroactive result edits use `TournamentSession.snapshotAndMutate`, so the snapshot and the
mutation occupy one queue slot and a snapshot failure leaves data, revision and audit untouched.

## 5. Results and errors

All new channels return a discriminated result:

```ts
type IpcResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: object } };
```

Validation and domain errors carry stable codes such as `INVALID_INPUT`, `DUPLICATE_TPN`,
`TEAM_REQUIRED`, `TRANSFER_REQUIRES_CONFIRMATION`, `ORDER_LOCKED`, `TOURNAMENT_LOCKED`,
`BACKUP_TOURNAMENT_MISMATCH`, `IMPORT_TOKEN_EXPIRED`.

## 6. File access

- `tournament:openDialog`, `files:importDatabase`, `files:importJson` and `import:analyze`
  open native dialogs in Main.
- Export/save destinations, including `print:exportPdf` PDF destinations, are chosen in Main
  through native dialogs and written with temporary files plus atomic rename.
- `userData/projector.json` stores projector window bounds, selected display, view/round,
  theme, auto-scroll speed and the standings quick filter. It is never a tournament
  database and no file path is accepted from a renderer. In packaged Windows builds
  `userData` is the writable `%APPDATA%\ArbiterDesk`, never the installation directory.
- Packaged builds keep the same IPC contract: `registerIpcRouter` trusts only the main,
  projector and print `webContents` registered by Main; unsolicited/untrusted senders receive
  `FORBIDDEN`. Native dialogs in `DialogService` still choose every open/save destination and
  PDFs are written atomically to the chosen path. Electron's `shell`/external-link APIs are
  not exposed.
- `tournament:openRecent` accepts only an opaque recent id from `userData/preferences.json`;
  the path never comes from the renderer.
- `preferences:removeRecent` accepts only that opaque recent id and atomically rewrites
  `preferences.json` without the selected entry. It never opens, moves or deletes the tournament
  file and preserves all other entries and last-directory preferences.
- `backup:restore` accepts a plain backup file name, validates the strict
  `arbiterdesk-*.db` pattern and resolves it inside the tournament `backups/` directory.
- `backup:delete` uses the same plain-name validation and strict backups-directory resolution.
  It deletes only the selected app-generated backup file and its own `-wal`/`-shm` sidecars,
  never the active database or unrelated files. Rejections return `INVALID_BACKUP_NAME` or
  `BACKUP_NOT_FOUND` without a broadcast; only a successful deletion emits
  `tournament:updated` with scope `BACKUP` and reason `BACKUP_DELETED`.
- `audit:list` is an ADMIN-only read contract. `AuditListRequest` has optional integer
  `offset >= 0` and `limit 1..200`; omitted values default to `offset = 0`, `limit = 50`.
  `AuditListResult` returns `{ entries, total, offset, limit, revision }`, where each entry has
  `{ id, revision, action, entityType, entityId, payload, createdAt }`. Entries are ordered by
  descending revision and paginated by offset; no page hides data permanently. `payload_json`
  is parsed safely (malformed JSON becomes `null`). The call runs inside `session.read`, never
  increments the revision, never appends an audit row and never emits a broadcast. There is no
  channel to edit or delete audit entries.

## 7. Single-writer mutation

`TournamentSession.mutate` runs inside `better-sqlite3` `transaction()`:

1. read the current tournament revision;
2. compute `revision + 1` and an ISO timestamp;
3. execute the service task synchronously;
4. update `tournaments.revision` and `updated_at`;
5. insert the `audit_log` row.

The broadcast happens only after the transaction returns. A thrown task rolls back the entity
change, the revision update and the audit row.

Round-manager mutations also use:

- `mutateGuarded(expectedRevision, ...)`: aborts with `STALE_REVISION` if another mutation
  committed after the read (important after an asynchronous pairing worker).
- `snapshotAndMutate({ reason, expectedRevision, ... })`: creates the verified snapshot and
  performs the guarded mutation in the same queue slot, so a snapshot failure leaves data,
  revision and audit untouched.

## 8. Packaged runtime verification (Step 7)

`npm run smoke:packaged` drives the packaged `ArbiterDesk.exe` through Chromium DevTools
Protocol against the real `window.arbiterDesk` bridge and native Win32 Save/Open dialogs
(foreground activation + clipboard/SendKeys). It verifies role isolation and production CSP/offline assets on the admin and
projector windows, `app:health` unpacked native/worker paths, tournament creation, CSV import,
Swiss rounds through the unpacked worker, results/standings/tie-breaks, team lineups with
reserves and inversion, PDF/JSON exports, backup creation/restore/safe deletion through the
real **Copie di sicurezza** UI, the **Attività** read-only log with pagination and hidden
technical details, the **Modifica abbinamenti** draft editor (valid swap, local duplicate
rejection, manual origin, restore), team audit pagination, restart persistence and removal of
a recent entry through the dashboard without deleting its `.db` file. Renderer
requests/resources are asserted to be `file://` only with zero HTTP(S)/WebSocket traffic; Main
logs are scanned for `ERR_FILE_NOT_FOUND`, ABI mismatch and load failures. See
`docs/testing.md` for details.

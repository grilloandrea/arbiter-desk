# IPC Contract

## 1. Principles

- The renderer never imports Electron, Node, `ipcRenderer`, SQLite or filesystem modules.
- Every privileged call goes through the typed `window.arbiterDesk` bridge exposed by the preload
  script.
- The Main process validates every DTO before touching a service or a database.
- The Main process checks the sender identity and role. Mutating channels accept only an
  `ADMIN` window; the future projector window will be `PROJECTOR` and read-only.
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
| `tournament:create` | invoke | admin | `TournamentSettingsInput` | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:openDialog` | invoke | admin | — | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:openRecent` | invoke | admin | `recentId` | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:readSettings` | invoke | trusted | `recentId` | `IpcResponse<TournamentSettingsInput>` |
| `tournament:close` | invoke | admin | — | `IpcResponse<CloseResult>` |
| `tournament:getSnapshot` | invoke | trusted | — | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:updateSettings` | invoke | admin | `TournamentSettingsInput` | `IpcResponse<MutationResult>` |
| `tournament:setStatus` | invoke | admin | `SETUP \| ACTIVE \| COMPLETED` | `IpcResponse<MutationResult>` |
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
| `files:exportDatabase` | invoke | admin | — (native dialog) | `IpcResponse<ExportResult \| null>` |
| `files:importDatabase` | invoke | admin | — (native dialogs) | `IpcResponse<TournamentSnapshot \| null>` |
| `files:exportJson` | invoke | admin | — (native dialog) | `IpcResponse<ExportResult \| null>` |
| `files:importJson` | invoke | admin | — (native dialogs) | `IpcResponse<TournamentSnapshot \| null>` |
| `tournament:updated` | event | trusted receivers | `TournamentUpdatedEvent` | — |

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

The event is sent after commit to every trusted window. The renderer calls
`tournament.getSnapshot()` and `preferences.get()` again. A stale response is discarded by
comparing its revision with the event revision in future consumers.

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
- Export/save destinations are chosen in Main and written with temporary files plus atomic
  rename.
- `tournament:openRecent` accepts only an opaque recent id from `userData/preferences.json`;
  the path never comes from the renderer.
- `backup:restore` accepts a plain backup file name, validates the strict
  `arbiterdesk-*.db` pattern and resolves it inside the tournament `backups/` directory.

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

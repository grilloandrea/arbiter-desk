import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { TournamentSettingsInput } from '../../src/shared/domain'
import { generateBergerSchedule } from '../../src/core/pairing/berger'
import { InProcessPairingRunner, type PairingRunner } from '../../src/main/services/pairingRunner'
import { RoundService } from '../../src/main/services/roundService'
import {
  createTempWorkspace,
  playerDraft,
  teamDraft,
  tournamentSettings,
  type TempWorkspace
} from '../helpers/database'

async function individualWorkspace(
  count: number,
  overrides: Partial<TournamentSettingsInput> = {}
): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings(overrides),
    workspace.databasePath
  )

  for (let index = 0; index < count; index += 1) {
    await workspace.players.create(
      playerDraft(`P${index + 1}`, 'Test', {
        tpn: index + 1,
        eloFide: 2000 - index * 10
      })
    )
  }

  await workspace.tournaments.setStatus('ACTIVE')
  return workspace
}

async function teamWorkspace(
  teams: number,
  boards: number,
  overrides: Partial<TournamentSettingsInput> = {}
): Promise<TempWorkspace> {
  const workspace = createTempWorkspace()
  await workspace.tournaments.create(
    tournamentSettings({
      mode: 'TEAM',
      boardsPerTeam: boards,
      ...overrides
    }),
    workspace.databasePath
  )

  for (let teamIndex = 1; teamIndex <= teams; teamIndex += 1) {
    await workspace.teams.create(teamDraft(`Team ${teamIndex}`))
    const snapshot = await workspace.session.getSnapshot()
    const team = snapshot?.teams.find((entry) => entry.name === `Team ${teamIndex}`)

    for (let playerIndex = 1; playerIndex <= boards + 1; playerIndex += 1) {
      await workspace.players.create(
        playerDraft(`T${teamIndex}P${playerIndex}`, 'Player', {
          teamId: team?.id,
          rosterOrder: playerIndex,
          eloFide: 2200 - teamIndex * 20 - playerIndex
        })
      )
    }
  }

  await workspace.tournaments.setStatus('ACTIVE')
  return workspace
}

async function completeRound(
  workspace: TempWorkspace,
  roundNumber: number,
  results: readonly string[]
): Promise<void> {
  await workspace.rounds.publish(roundNumber)
  const state = await workspace.rounds.getState({ roundNumber })
  const matches = state.detail?.matches ?? []

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index]
    const result = results[index] ?? 'PENDING'

    if (match !== undefined && match.byeType === 'NONE') {
      await workspace.rounds.enterResult({
        roundNumber,
        tableNumber: match.tableNumber,
        result: result as never
      })
    }
  }

  await workspace.rounds.complete(roundNumber)
}

function homeLineup(
  games: readonly {
    boardNumber: number
    whitePlayerId: string | null
    blackPlayerId: string | null
  }[]
): (string | null)[] {
  return [...games]
    .sort((left, right) => left.boardNumber - right.boardNumber)
    .map((game) =>
      game.boardNumber % 2 === 1 ? game.whitePlayerId : game.blackPlayerId
    )
}

describe('round manager flow', () => {
  it('generates, publishes, records results and pairs a second round', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      let state = await workspace.rounds.getState({ roundNumber: 1 })
      expect(state.detail?.status).toBe('DRAFT')
      expect(state.detail?.matches).toHaveLength(2)
      expect(state.detail?.matches.map((match) => match.result)).toEqual([
        'PENDING',
        'PENDING'
      ])

      const backups = await workspace.tournaments.listBackups()
      expect(
        backups.some((backup) => backup.reason === 'ROUND_GENERATION')
      ).toBe(true)

      await completeRound(workspace, 1, ['1-0', '1/2-1/2'])
      state = await workspace.rounds.getState({ roundNumber: 1 })
      expect(state.detail?.status).toBe('COMPLETED')
      expect(state.standings?.throughRound).toBe(1)

      const top = state.standings?.rows[0]
      expect(top?.scoreX2).toBe(2)

      await workspace.rounds.generate({ roundNumber: 2 })
      state = await workspace.rounds.getState({ roundNumber: 2 })
      expect(state.detail?.status).toBe('DRAFT')
      expect(state.detail?.matches).toHaveLength(2)
      expect(state.detail?.stale).toBe(false)

      const firstRound = await workspace.rounds.getState({ roundNumber: 1 })
      const previousPairs = new Set(
        (firstRound.detail?.matches ?? []).map((match) =>
          [match.whiteEntityId, match.blackEntityId].sort().join('|')
        )
      )

      for (const match of state.detail?.matches ?? []) {
        expect(
          previousPairs.has(
            [match.whiteEntityId, match.blackEntityId].sort().join('|')
          )
        ).toBe(false)
      }
    } finally {
      workspace.cleanup()
    }
  })

  it('adds a pairing bye with an odd field and keeps requested byes', async () => {
    const workspace = await individualWorkspace(5)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      const state = await workspace.rounds.getState({ roundNumber: 1 })
      const byes =
        state.detail?.matches.filter((match) => match.byeType === 'PAIRING_BYE') ??
        []

      expect(byes).toHaveLength(1)
      expect(state.detail?.matches).toHaveLength(3)
      expect(
        state.detail?.warnings.some(
          (warning) => warning.code === 'PAIRING_BYE_ASSIGNED'
        )
      ).toBe(true)
    } finally {
      workspace.cleanup()
    }
  })

  it('records a requested bye for a paused participant with the configured award', async () => {
    const workspace = await individualWorkspace(5, { byePointsMode: 0.5 })

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await completeRound(workspace, 1, ['1-0', '1-0'])
      const player = (await workspace.session.getSnapshot())?.players[0]

      await workspace.rounds.setAvailability({
        entityId: player?.id as string,
        action: 'PAUSE_ROUND',
        roundNumber: 2
      })
      await workspace.rounds.generate({ roundNumber: 2 })
      const state = await workspace.rounds.getState({ roundNumber: 2 })
      const requested = state.detail?.matches.find(
        (match) => match.byeType === 'REQUESTED_BYE'
      )

      expect(requested?.whiteEntityId).toBe(player?.id)
      expect(requested?.whiteMatchPointsX2).toBe(1)
      expect(requested?.whiteBoardPointsX2).toBe(1)
      expect(
        state.detail?.matches.some((match) => match.whiteEntityId === player?.id && match.byeType === 'NONE')
      ).toBe(false)
    } finally {
      workspace.cleanup()
    }
  })

  it('inserts zero-point late-entry byes and keeps the late entrant paired', async () => {
    const workspace = await individualWorkspace(4, { byePointsMode: 0.5 })

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await completeRound(workspace, 1, ['1-0', '1-0'])
      await workspace.rounds.generate({ roundNumber: 2 })
      await completeRound(workspace, 2, ['1-0', '1-0'])
      await workspace.players.create(
        playerDraft('Late', 'Entry', { eloFide: 1500 })
      )
      const late = (await workspace.session.getSnapshot())?.players.find(
        (player) => player.firstName === 'Late'
      )

      await workspace.rounds.generate({ roundNumber: 3 })

      for (const roundNumber of [1, 2]) {
        const round = await workspace.rounds.getState({ roundNumber })
        const bye = round.detail?.matches.find(
          (match) =>
            match.whiteEntityId === late?.id &&
            match.byeType === 'REQUESTED_BYE'
        )
        expect(bye).toBeDefined()
        expect(bye?.whiteBoardPointsX2).toBe(0)
        expect(bye?.whiteMatchPointsX2).toBe(0)
      }

      const third = await workspace.rounds.getState({ roundNumber: 3 })
      expect(
        third.detail?.matches.some(
          (match) =>
            match.byeType !== 'REQUESTED_BYE' &&
            (match.whiteEntityId === late?.id || match.blackEntityId === late?.id)
        )
      ).toBe(true)
      expect(
        third.standings?.rows.find((row) => row.entityId === late?.id)?.scoreX2
      ).toBe(0)
    } finally {
      workspace.cleanup()
    }
  })

  it('allows a manual rematch with a persistent warning and rejects structural duplicates', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await completeRound(workspace, 1, ['1-0', '1-0'])
      const firstRound = await workspace.rounds.getState({ roundNumber: 1 })
      const previous = firstRound.detail?.matches.filter(
        (match) => match.byeType === 'NONE'
      ) ?? []
      await workspace.rounds.generate({ roundNumber: 2 })
      const state = await workspace.rounds.getState({ roundNumber: 2 })
      const matches = state.detail?.matches ?? []
      expect(matches.length).toBe(previous.length)

      const pairings = previous.map((match, index) => ({
        tableNumber: index + 1,
        whiteEntityId: match.whiteEntityId,
        blackEntityId: match.blackEntityId as string,
        byeType: 'NONE' as const
      }))

      await workspace.rounds.savePairings({ roundNumber: 2, pairings })
      let after = await workspace.rounds.getState({ roundNumber: 2 })
      const rematchWarnings =
        after.detail?.warnings.filter((warning) => warning.code === 'REMATCH') ?? []
      expect(rematchWarnings.length).toBeGreaterThan(0)
      expect(
        after.detail?.matches.some((match) => match.isManual)
      ).toBe(true)

      await workspace.rounds.acknowledgeWarning({
        roundNumber: 2,
        warningId: rematchWarnings[0].id
      })
      after = await workspace.rounds.getState({ roundNumber: 2 })
      expect(
        after.detail?.warnings.find((warning) => warning.id === rematchWarnings[0].id)
          ?.acknowledged
      ).toBe(true)

      await expect(
        workspace.rounds.savePairings({
          roundNumber: 2,
          pairings: [
            {
              tableNumber: 1,
              whiteEntityId: pairings[0].whiteEntityId,
              blackEntityId: pairings[0].blackEntityId,
              byeType: 'NONE'
            },
            {
              tableNumber: 2,
              whiteEntityId: pairings[0].whiteEntityId,
              blackEntityId: pairings[0].blackEntityId,
              byeType: 'NONE'
            }
          ]
        })
      ).rejects.toMatchObject({ code: 'DUPLICATE_ENTITY' })
    } finally {
      workspace.cleanup()
    }
  })

  it('reopens a completed round, updates standings and marks future rounds stale', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await completeRound(workspace, 1, ['1-0', '1-0'])
      const before = await workspace.rounds.getState({ roundNumber: 1 })
      const loser = before.detail?.matches[0]?.blackEntityId as string
      const loserScore =
        before.standings?.rows.find((row) => row.entityId === loser)?.scoreX2 ?? 0

      await workspace.rounds.generate({ roundNumber: 2 })
      await workspace.rounds.reopen(1)
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 1,
        result: '0-1'
      })
      await workspace.rounds.complete(1)

      const after = await workspace.rounds.getState({ roundNumber: 1 })
      expect(
        after.standings?.rows.find((row) => row.entityId === loser)?.scoreX2
      ).toBe(loserScore + 2)

      const second = await workspace.rounds.getState({ roundNumber: 2 })
      expect(second.detail?.stale).toBe(true)

      const backups = await workspace.tournaments.listBackups()
      expect(
        backups.some((backup) => backup.reason === 'RETROACTIVE_CORRECTION')
      ).toBe(true)
    } finally {
      workspace.cleanup()
    }
  })

  it('does not mutate anything when the pairing worker or the snapshot fails', async () => {
    const workerWorkspace = await individualWorkspace(4)

    try {
      const failing: PairingRunner = {
        run: async () => {
          throw new Error('worker down')
        }
      }
      const service = new RoundService(
        workerWorkspace.session,
        () => undefined,
        failing
      )
      const revision = (await workerWorkspace.session.getSnapshot())?.tournament
        .revision

      await expect(service.generate({ roundNumber: 1 })).rejects.toThrow(
        'worker down'
      )
      const afterWorker = await workerWorkspace.rounds.getState()
      expect(afterWorker.rounds).toHaveLength(0)
      expect(afterWorker.revision).toBe(revision)

      rmSync(join(workerWorkspace.directory, 'backups'), {
        recursive: true,
        force: true
      })
      writeFileSync(
        join(workerWorkspace.directory, 'backups'),
        'not a directory'
      )
      await expect(
        workerWorkspace.rounds.generate({ roundNumber: 1 })
      ).rejects.toBeTruthy()
      const afterSnapshot = await workerWorkspace.rounds.getState()
      expect(afterSnapshot.rounds).toHaveLength(0)
      expect(afterSnapshot.revision).toBe(revision)
    } finally {
      workerWorkspace.cleanup()
    }
  })

  it('requires explicit confirmation to regenerate a published round and to pair after an incomplete round', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      const state = await workspace.rounds.getState({ roundNumber: 1 })
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 1,
        result: '1-0'
      })

      await expect(
        workspace.rounds.generate({ roundNumber: 1, regenerate: true })
      ).rejects.toMatchObject({ code: 'DESTRUCTIVE_CONFIRMATION_REQUIRED' })

      await expect(
        workspace.rounds.generate({ roundNumber: 2 })
      ).rejects.toMatchObject({ code: 'PREVIOUS_ROUND_NOT_COMPLETED' })

      const regenerated = await workspace.rounds.generate({
        roundNumber: 1,
        regenerate: true,
        confirmDestructive: true
      })
      expect(regenerated.revision).toBeGreaterThan(0)
      const after = await workspace.rounds.getState({ roundNumber: 1 })
      expect(after.detail?.status).toBe('DRAFT')
      expect(
        after.detail?.matches.every((match) => match.result === 'PENDING')
      ).toBe(true)

      await workspace.rounds.publish(1)
      await workspace.rounds.enterResult({
        roundNumber: 1,
        tableNumber: 2,
        result: '1-0'
      })
      await workspace.rounds.generate({
        roundNumber: 2,
        confirmPendingPrevious: true
      })
      const second = await workspace.rounds.getState({ roundNumber: 2 })
      expect(
        second.detail?.warnings.some(
          (warning) => warning.code === 'PREVIOUS_ROUND_NOT_COMPLETED'
        )
      ).toBe(true)
      expect(state.detail?.matches.length).toBe(2)
    } finally {
      workspace.cleanup()
    }
  })

  it('keeps a completed round untouched when the retroactive snapshot fails', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await completeRound(workspace, 1, ['1-0', '1-0'])
      await workspace.rounds.generate({ roundNumber: 2 })
      const before = await workspace.session.getSnapshot()

      rmSync(join(workspace.directory, 'backups'), {
        recursive: true,
        force: true
      })
      writeFileSync(
        join(workspace.directory, 'backups'),
        'not a directory'
      )

      await expect(workspace.rounds.reopen(1)).rejects.toBeTruthy()
      const after = await workspace.rounds.getState({ roundNumber: 1 })
      expect(after.detail?.status).toBe('COMPLETED')
      expect(after.revision).toBe(before?.tournament.revision)
    } finally {
      workspace.cleanup()
    }
  })

  it('does not commit a pairing when the revision changes while the worker runs', async () => {
    const workspace = await individualWorkspace(4)

    try {
      let release: () => void = () => undefined
      let started: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        release = resolve
      })
      const workerStarted = new Promise<void>((resolve) => {
        started = resolve
      })
      const base = new InProcessPairingRunner()
      const runner: PairingRunner = {
        run: async (input) => {
          const outcome = await base.run(input)
          started()
          await gate
          return outcome
        }
      }
      const service = new RoundService(
        workspace.session,
        () => undefined,
        runner
      )
      const pending = service.generate({ roundNumber: 1 })
      await workerStarted
      await workspace.players.create(
        playerDraft('Concurrent', 'Change', { eloFide: 1700 })
      )
      release()

      await expect(pending).rejects.toMatchObject({ code: 'STALE_REVISION' })
      const state = await workspace.rounds.getState()
      expect(state.rounds).toHaveLength(0)
      expect(state.participants).toHaveLength(5)
    } finally {
      workspace.cleanup()
    }
  })

  it('inverts an individual pairing and swaps the game players', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      const before = await workspace.rounds.getState({ roundNumber: 1 })
      const match = before.detail?.matches[0]
      const oldWhite = match?.whiteEntityId as string
      const oldBlack = match?.blackEntityId as string

      await workspace.rounds.invertMatch({ roundNumber: 1, tableNumber: 1 })
      const after = await workspace.rounds.getState({ roundNumber: 1 })
      const inverted = after.detail?.matches[0]

      expect(inverted?.whiteEntityId).toBe(oldBlack)
      expect(inverted?.blackEntityId).toBe(oldWhite)
      expect(inverted?.games[0]?.whitePlayerId).toBe(oldBlack)
      expect(inverted?.games[0]?.blackPlayerId).toBe(oldWhite)
    } finally {
      workspace.cleanup()
    }
  })

  it('updates team GP and MP in the same result transaction and rejects completion while pending', async () => {
    const workspace = await teamWorkspace(2, 4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      let state = await workspace.rounds.getState({ roundNumber: 1 })

      await workspace.rounds.enterBoardResult({
        roundNumber: 1,
        tableNumber: 1,
        boardNumber: 1,
        result: '1-0'
      })
      state = await workspace.rounds.getState({ roundNumber: 1 })
      let current = state.detail?.matches[0]
      expect(current?.whiteBoardPointsX2).toBe(2)
      expect(current?.whiteMatchPointsX2).toBe(0)
      expect(current?.blackMatchPointsX2).toBe(0)

      for (const boardNumber of [2, 3, 4]) {
        await workspace.rounds.enterBoardResult({
          roundNumber: 1,
          tableNumber: 1,
          boardNumber,
          result: '1-0'
        })
      }

      state = await workspace.rounds.getState({ roundNumber: 1 })
      current = state.detail?.matches[0]
      expect(current?.whiteBoardPointsX2).toBe(4)
      expect(current?.blackBoardPointsX2).toBe(4)
      expect(current?.whiteMatchPointsX2).toBe(2)
      expect(current?.blackMatchPointsX2).toBe(2)
      expect(current?.games.every((game) => game.result === '1-0')).toBe(true)

      await expect(
        workspace.rounds.enterBoardResult({
          roundNumber: 1,
          tableNumber: 1,
          boardNumber: 1,
          result: 'BYE' as never
        })
      ).rejects.toBeTruthy()

      await workspace.rounds.complete(1)
      state = await workspace.rounds.getState({ roundNumber: 1 })
      expect(state.detail?.status).toBe('COMPLETED')
    } finally {
      workspace.cleanup()
    }
  })

  it('reports cached score divergence before it can become authoritative', async () => {
    const workspace = await individualWorkspace(4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      const database = workspace.manager.requireConnection()
      database
        .prepare(
          'UPDATE matches SET white_board_pts_x2 = 99 WHERE table_number = 1'
        )
        .run()
      const state = await workspace.rounds.getState({ roundNumber: 1 })
      expect(state.cacheWarnings.length).toBeGreaterThan(0)
    } finally {
      workspace.cleanup()
    }
  })

  it('uses a deterministic Berger schedule and rejects canonical late entry', async () => {
    const workspace = await individualWorkspace(5, {
      pairingSystem: 'ROUND_ROBIN',
      totalRounds: 5
    })

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      const first = await workspace.rounds.getState({ roundNumber: 1 })
      expect(first.detail?.matches).toHaveLength(3)
      expect(
        first.detail?.matches.filter((match) => match.byeType === 'SCHEDULED_BYE')
      ).toHaveLength(1)

      const snapshot = await workspace.session.getSnapshot()
      const schedule = generateBergerSchedule(
        (snapshot?.players ?? []).map((player) => ({
          id: player.id,
          tpn: player.tpn as number
        })),
        1
      )
      const secondRound = schedule.rounds[1]
      const scheduled = secondRound?.pairs[0]?.whiteEntityId as string

      await workspace.rounds.publish(1)
      for (const match of first.detail?.matches ?? []) {
        if (match.byeType === 'NONE') {
          await workspace.rounds.enterResult({
            roundNumber: 1,
            tableNumber: match.tableNumber,
            result: '1-0'
          })
        }
      }
      await workspace.rounds.complete(1)

      await workspace.rounds.setAvailability({
        entityId: scheduled,
        action: 'WITHDRAW'
      })
      await workspace.rounds.generate({ roundNumber: 2 })
      const second = await workspace.rounds.getState({ roundNumber: 2 })
      const forfeit = second.detail?.matches.find(
        (match) =>
          match.byeType === 'FORFEIT' &&
          (match.whiteEntityId === scheduled || match.blackEntityId === scheduled)
      )
      expect(forfeit).toBeDefined()
      expect(forfeit?.games).toHaveLength(0)

      await workspace.rounds.publish(2)
      for (const match of second.detail?.matches ?? []) {
        if (match.byeType === 'NONE') {
          for (const game of match.games) {
            if (game.result === 'PENDING') {
              await workspace.rounds.enterResult({
                roundNumber: 2,
                tableNumber: match.tableNumber,
                result: '1-0'
              })
            }
          }
        }
      }
      await workspace.rounds.complete(2)

      await workspace.players.create(
        playerDraft('Canonical', 'Late', { eloFide: 1500 })
      )
      await expect(
        workspace.rounds.generate({ roundNumber: 3 })
      ).rejects.toMatchObject({ code: 'ROUND_ROBIN_LATE_ENTRY' })
    } finally {
      workspace.cleanup()
    }
  })
})

describe('team round manager', () => {
  it('inverts all board colours for 1, 4 and 7 boards', async () => {
    for (const boards of [1, 4, 7]) {
      const workspace = await teamWorkspace(2, boards)

      try {
        await workspace.rounds.generate({ roundNumber: 1 })
        const before = await workspace.rounds.getState({ roundNumber: 1 })
        const match = before.detail?.matches[0]
        expect(match?.games).toHaveLength(boards)
        const oldWhite = match?.whiteEntityId as string
        const oldBlack = match?.blackEntityId as string
        const oldGames = match?.games ?? []

        await workspace.rounds.invertMatch({ roundNumber: 1, tableNumber: 1 })
        const after = await workspace.rounds.getState({ roundNumber: 1 })
        const inverted = after.detail?.matches[0]

        expect(inverted?.whiteEntityId).toBe(oldBlack)
        expect(inverted?.blackEntityId).toBe(oldWhite)
        expect(inverted?.games).toHaveLength(boards)

        for (let index = 0; index < boards; index += 1) {
          expect(inverted?.games[index]?.whitePlayerId).toBe(
            oldGames[index]?.blackPlayerId
          )
          expect(inverted?.games[index]?.blackPlayerId).toBe(
            oldGames[index]?.whitePlayerId
          )
        }
      } finally {
        workspace.cleanup()
      }
    }
  })

  it('selects formations with reserves, enforces or frees the board order and converts vacancies into forfeits', async () => {
    const enforced = await teamWorkspace(2, 4)

    try {
      await enforced.rounds.generate({ roundNumber: 1 })
      const snapshot = await enforced.session.getSnapshot()
      const team = snapshot?.teams[0]
      const roster = (snapshot?.players ?? [])
        .filter((player) => player.teamId === team?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      expect(roster).toHaveLength(5)

      const selected = [roster[0], roster[2], roster[3], roster[4]]
      await enforced.rounds.saveLineups({
        roundNumber: 1,
        tableNumber: 1,
        homePlayerIds: selected.map((player) => player?.id as string),
        awayPlayerIds: (snapshot?.players ?? [])
          .filter((player) => player.teamId === snapshot?.teams[1]?.id)
          .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
          .slice(0, 4)
          .map((player) => player.id)
      })

      let state = await enforced.rounds.getState({ roundNumber: 1 })
      expect(homeLineup(state.detail?.matches[0]?.games ?? [])).toEqual([
        roster[0]?.id,
        roster[2]?.id,
        roster[3]?.id,
        roster[4]?.id
      ])

      await enforced.rounds.saveLineups({
        roundNumber: 1,
        tableNumber: 1,
        homePlayerIds: [
          roster[0]?.id as string,
          roster[2]?.id as string,
          roster[3]?.id as string,
          null
        ],
        awayPlayerIds: (snapshot?.players ?? [])
          .filter((player) => player.teamId === snapshot?.teams[1]?.id)
          .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
          .slice(0, 4)
          .map((player) => player.id)
      })
      state = await enforced.rounds.getState({ roundNumber: 1 })
      const vacancy = state.detail?.matches[0]?.games.find(
        (game) => game.boardNumber === 4
      )
      expect(vacancy?.blackPlayerId).toBeNull()
      expect(vacancy?.result).toBe('1F-0F')
    } finally {
      enforced.cleanup()
    }

    const free = await teamWorkspace(2, 4, { enforceBoardOrder: false })

    try {
      await free.rounds.generate({ roundNumber: 1 })
      const snapshot = await free.session.getSnapshot()
      const team = snapshot?.teams[0]
      const roster = (snapshot?.players ?? [])
        .filter((player) => player.teamId === team?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      const order = [roster[4], roster[0], roster[3], roster[2]]

      await free.rounds.saveLineups({
        roundNumber: 1,
        tableNumber: 1,
        homePlayerIds: order.map((player) => player?.id as string),
        awayPlayerIds: (snapshot?.players ?? [])
          .filter((player) => player.teamId === snapshot?.teams[1]?.id)
          .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
          .slice(0, 4)
          .map((player) => player.id)
      })

      const state = await free.rounds.getState({ roundNumber: 1 })
      expect(homeLineup(state.detail?.matches[0]?.games ?? [])).toEqual(
        order.map((player) => player?.id)
      )
    } finally {
      free.cleanup()
    }
  })

  it('values an entire match forfeit consistently and completes the round', async () => {
    const workspace = await teamWorkspace(2, 4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      const state = await workspace.rounds.getState({ roundNumber: 1 })
      const match = state.detail?.matches[0]
      const winner = match?.whiteEntityId as string

      await workspace.rounds.matchForfeit({
        roundNumber: 1,
        tableNumber: 1,
        winnerEntityId: winner
      })

      const after = await workspace.rounds.getState({ roundNumber: 1 })
      const forfeit = after.detail?.matches[0]
      expect(forfeit?.byeType).toBe('NONE')
      expect(forfeit?.games).toHaveLength(4)
      expect(
        forfeit?.games.every(
          (game) => game.result === '1F-0F' || game.result === '0F-1F'
        )
      ).toBe(true)
      expect(forfeit?.whiteMatchPointsX2).toBe(4)
      expect(forfeit?.whiteBoardPointsX2).toBe(8)
      expect(forfeit?.blackBoardPointsX2).toBe(0)

      await workspace.rounds.complete(1)
      const completed = await workspace.rounds.getState({ roundNumber: 1 })
      expect(completed.detail?.status).toBe('COMPLETED')
    } finally {
      workspace.cleanup()
    }
  })

  it('requires confirmation before correcting a published lineup', async () => {
    const workspace = await teamWorkspace(2, 4)

    try {
      await workspace.rounds.generate({ roundNumber: 1 })
      await workspace.rounds.publish(1)
      const snapshot = await workspace.session.getSnapshot()
      const team = snapshot?.teams[0]
      const roster = (snapshot?.players ?? [])
        .filter((player) => player.teamId === team?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      const away = (snapshot?.players ?? [])
        .filter((player) => player.teamId === snapshot?.teams[1]?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
        .slice(0, 4)
        .map((player) => player.id)
      const home = [roster[1], roster[0], roster[2], roster[3]].map(
        (player) => player?.id as string
      )

      await expect(
        workspace.rounds.saveLineups({
          roundNumber: 1,
          tableNumber: 1,
          homePlayerIds: home,
          awayPlayerIds: away
        })
      ).rejects.toMatchObject({ code: 'CORRECTION_CONFIRMATION_REQUIRED' })

      await workspace.rounds.saveLineups({
        roundNumber: 1,
        tableNumber: 1,
        homePlayerIds: home,
        awayPlayerIds: away,
        confirmCorrection: true
      })
      const backups = await workspace.tournaments.listBackups()
      expect(
        backups.some((backup) => backup.reason === 'RETROACTIVE_CORRECTION')
      ).toBe(true)
    } finally {
      workspace.cleanup()
    }
  })
})

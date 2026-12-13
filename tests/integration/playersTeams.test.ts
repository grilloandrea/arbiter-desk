import { describe, expect, it } from 'vitest'
import { createTempWorkspace, playerDraft, teamDraft, tournamentSettings } from '../helpers/database'

describe('players and teams', () => {
  it('assigns individual TPNs, updates all fields and blocks duplicate TPNs', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      await workspace.players.create(playerDraft('Mario', 'Rossi'))
      await workspace.players.create(playerDraft('Luca', 'Bianchi', { tpn: 7 }))
      await workspace.players.create(
        playerDraft('Anna', 'Verdi', { titleCategory: 'FM', eloFide: 2100 })
      )

      let snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players.map((player) => player.tpn)).toEqual([1, 7, 8])

      await expect(
        workspace.players.create(playerDraft('Duplicato', 'TPN', { tpn: 7 }))
      ).rejects.toMatchObject({ code: 'DUPLICATE_TPN' })

      const anna = snapshot?.players.find((player) => player.firstName === 'Anna')
      expect(anna).toBeDefined()

      await workspace.players.update({
        ...playerDraft('Anna', 'Verdi', {
          titleCategory: 'FM',
          eloFide: 2200,
          eloFsi: 2150,
          birthYear: 1998,
          federation: 'FRA',
          fideId: '12345',
          pausedRounds: [2, 3],
          isActive: false
        }),
        id: anna?.id as string
      })

      snapshot = await workspace.session.getSnapshot()
      const updated = snapshot?.players.find((player) => player.id === anna?.id)
      expect(updated).toMatchObject({
        titleCategory: 'FM',
        eloFide: 2200,
        eloFsi: 2150,
        birthYear: 1998,
        federation: 'FRA',
        fideId: '12345',
        pausedRounds: [2, 3],
        isActive: false
      })

      await workspace.players.delete(anna?.id as string)
      snapshot = await workspace.session.getSnapshot()
      expect(snapshot?.players).toHaveLength(2)
    } finally {
      workspace.cleanup()
    }
  })

  it('maintains unlimited team rosters, roster order and average Elo from the first B active players', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ mode: 'TEAM', boardsPerTeam: 2 }),
        workspace.databasePath
      )
      await workspace.teams.create(teamDraft('Squadra A'))
      await workspace.teams.create(teamDraft('Squadra B'))

      const snapshot = await workspace.session.getSnapshot()
      const teamA = snapshot?.teams.find((team) => team.name === 'Squadra A')
      const teamB = snapshot?.teams.find((team) => team.name === 'Squadra B')
      expect(teamA?.id).toBeDefined()
      expect(teamB?.id).toBeDefined()

      await workspace.players.create(
        playerDraft('P1', 'A', { teamId: teamA?.id, eloFide: 2000 })
      )
      await workspace.players.create(
        playerDraft('P2', 'A', { teamId: teamA?.id, eloFide: 1800 })
      )
      await workspace.players.create(
        playerDraft('P3', 'A', { teamId: teamA?.id, eloFide: 2200 })
      )
      await workspace.players.create(
        playerDraft('P4', 'A', { teamId: teamA?.id, eloFide: 1600, isActive: false })
      )
      await workspace.players.create(
        playerDraft('P1', 'B', { teamId: teamB?.id, eloFide: 2100 })
      )

      let current = await workspace.session.getSnapshot()
      let currentA = current?.teams.find((team) => team.id === teamA?.id)
      expect(currentA).toMatchObject({
        averageEloSum: 3800,
        averageEloCount: 2,
        averageElo: 1900
      })
      expect(current?.players.filter((player) => player.teamId === teamA?.id)).toHaveLength(4)

      const rosterA = current?.players
        .filter((player) => player.teamId === teamA?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      expect(rosterA?.map((player) => player.firstName)).toEqual(['P1', 'P2', 'P3', 'P4'])

      const nextOrder = [rosterA?.[2], rosterA?.[0], rosterA?.[1], rosterA?.[3]]
      await workspace.players.reorder({
        kind: 'ROSTER',
        teamId: teamA?.id as string,
        orderedIds: nextOrder.map((player) => player?.id as string)
      })

      current = await workspace.session.getSnapshot()
      currentA = current?.teams.find((team) => team.id === teamA?.id)
      expect(currentA).toMatchObject({
        averageEloSum: 4200,
        averageEloCount: 2,
        averageElo: 2100
      })

      const reordered = current?.players
        .filter((player) => player.teamId === teamA?.id)
        .sort((left, right) => (left.rosterOrder ?? 0) - (right.rosterOrder ?? 0))
      expect(reordered?.map((player) => player.firstName)).toEqual(['P3', 'P1', 'P2', 'P4'])
    } finally {
      workspace.cleanup()
    }
  })

  it('requires explicit confirmation and a snapshot for a transfer after start', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ mode: 'TEAM' }),
        workspace.databasePath
      )
      await workspace.teams.create(teamDraft('A'))
      await workspace.teams.create(teamDraft('B'))
      const snapshot = await workspace.session.getSnapshot()
      const teamA = snapshot?.teams[0]
      const teamB = snapshot?.teams[1]
      const created = await workspace.players.create(
        playerDraft('Mario', 'Rossi', { teamId: teamA?.id })
      )
      expect(created.revision).toBe(4)

      await workspace.tournaments.setStatus('ACTIVE')
      const player = (await workspace.session.getSnapshot())?.players[0]

      await expect(
        workspace.players.transfer({
          playerId: player?.id as string,
          teamId: teamB?.id as string,
          confirmHistoryChange: false
        })
      ).rejects.toMatchObject({ code: 'TRANSFER_REQUIRES_CONFIRMATION' })

      await workspace.players.transfer({
        playerId: player?.id as string,
        teamId: teamB?.id as string,
        confirmHistoryChange: true
      })

      const after = await workspace.session.getSnapshot()
      expect(after?.players[0].teamId).toBe(teamB?.id)
      expect(after?.tournament.revision).toBe(6)
      expect(workspace.preferences.get().recentTournaments[0].status).toBe('ACTIVE')

      const backups = await workspace.tournaments.listBackups()
      expect(backups.some((backup) => backup.reason === 'RETROACTIVE_CORRECTION')).toBe(true)
    } finally {
      workspace.cleanup()
    }
  })

  it('locks TPN/roster order after a published round and blocks deletion of game history', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(tournamentSettings(), workspace.databasePath)
      await workspace.players.create(playerDraft('A', 'One', { tpn: 1 }))
      await workspace.players.create(playerDraft('B', 'Two', { tpn: 2 }))
      const snapshot = await workspace.session.getSnapshot()
      const first = snapshot?.players[0]
      const second = snapshot?.players[1]
      const tournament = snapshot?.tournament
      const database = workspace.manager.requireConnection()
      const now = new Date().toISOString()

      database
        .prepare(
          `INSERT INTO rounds (id, tournament_id, round_number, status, generated_at)
           VALUES (?, ?, ?, 'PUBLISHED', ?)`
        )
        .run('round-1', tournament?.id, 1, now)
      database
        .prepare(
          `INSERT INTO matches (
            id, round_id, table_number, white_entity_id, black_entity_id,
            white_match_pts_x2, black_match_pts_x2, white_board_pts_x2, black_board_pts_x2,
            bye_type, origin, is_manual, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 0, 0, 0, 0, 'NONE', 'ENGINE', 0, ?, ?)`
        )
        .run('match-1', 'round-1', 1, first?.id, second?.id, now, now)
      database
        .prepare(
          `INSERT INTO games (id, match_id, board_number, white_player_id, black_player_id, result, created_at, updated_at)
           VALUES (?, ?, 1, ?, ?, 'PENDING', ?, ?)`
        )
        .run('game-1', 'match-1', first?.id, second?.id, now, now)

      await expect(
        workspace.players.reorder({
          kind: 'TPN',
          orderedIds: [second?.id as string, first?.id as string]
        })
      ).rejects.toMatchObject({ code: 'ORDER_LOCKED' })

      await expect(workspace.players.delete(first?.id as string)).rejects.toMatchObject({
        code: 'PLAYER_HAS_HISTORY'
      })
    } finally {
      workspace.cleanup()
    }
  })

  it('blocks team deletion while a roster exists', async () => {
    const workspace = createTempWorkspace()

    try {
      await workspace.tournaments.create(
        tournamentSettings({ mode: 'TEAM' }),
        workspace.databasePath
      )
      await workspace.teams.create(teamDraft('A'))
      const snapshot = await workspace.session.getSnapshot()
      const team = snapshot?.teams[0]
      await workspace.players.create(playerDraft('P', 'One', { teamId: team?.id }))

      await expect(workspace.teams.delete(team?.id as string)).rejects.toMatchObject({
        code: 'TEAM_HAS_PLAYERS'
      })
    } finally {
      workspace.cleanup()
    }
  })
})

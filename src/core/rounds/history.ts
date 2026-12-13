import type { Color, EntityId, FloatDirection, PairingParticipant } from '../types'
import { calculateStandings } from '../standings/standings'
import type { EncounterRecord, StandingsParticipant } from '../standings/types'
import type {
  HistoryRound,
  RoundHistoryInput,
  RoundHistoryOutcome
} from './types'

interface RoundPoints {
  readonly roundNumber: number
  readonly points: ReadonlyMap<EntityId, number>
}

function pointsOf(encounter: EncounterRecord, mode: 'INDIVIDUAL' | 'TEAM'): number {
  return mode === 'TEAM'
    ? encounter.ownMatchPointsX2 ?? 0
    : encounter.ownGamePointsX2
}

function orderedEncounters(row: {
  readonly encounters: readonly EncounterRecord[]
}): EncounterRecord[] {
  return [...row.encounters].sort((left, right) => {
    if (left.roundNumber !== right.roundNumber) {
      return left.roundNumber - right.roundNumber
    }

    return left.tableNumber - right.tableNumber
  })
}

function buildRoundPoints(
  rows: readonly { readonly entityId: EntityId; readonly encounters: readonly EncounterRecord[] }[],
  rounds: readonly HistoryRound[],
  mode: 'INDIVIDUAL' | 'TEAM'
): RoundPoints[] {
  return rounds.map((round) => {
    const points = new Map<EntityId, number>()

    for (const row of rows) {
      let total = 0

      for (const encounter of row.encounters) {
        if (encounter.roundNumber === round.roundNumber) {
          total += pointsOf(encounter, mode)
        }
      }

      if (total !== 0) {
        points.set(row.entityId, total)
      }
    }

    return { roundNumber: round.roundNumber, points }
  })
}

function cumulativeBefore(
  participants: readonly StandingsParticipant[],
  rounds: readonly RoundPoints[]
): Map<number, ReadonlyMap<EntityId, number>> {
  const result = new Map<number, ReadonlyMap<EntityId, number>>()
  const current = new Map<EntityId, number>()

  for (const participant of participants) {
    current.set(participant.id, 0)
  }

  for (const round of rounds) {
    result.set(round.roundNumber, new Map(current))

    for (const [entityId, points] of round.points) {
      current.set(entityId, (current.get(entityId) ?? 0) + points)
    }
  }

  return result
}

function lastFloatOf(
  participantId: EntityId,
  encounters: readonly EncounterRecord[],
  before: ReadonlyMap<number, ReadonlyMap<EntityId, number>>
): FloatDirection {
  const real = encounters.filter(
    (encounter) => encounter.byeType === 'NONE' && encounter.opponentId !== null
  )
  const last = real[real.length - 1]

  if (last === undefined || last.opponentId === null) {
    return 'NONE'
  }

  const ownBefore = before.get(last.roundNumber)?.get(participantId) ?? 0
  const opponentBefore = before.get(last.roundNumber)?.get(last.opponentId) ?? 0

  if (ownBefore > opponentBefore) {
    return 'DOWN'
  }

  if (ownBefore < opponentBefore) {
    return 'UP'
  }

  return 'NONE'
}

interface ColorState {
  colorHistory: Color[]
  opponentIds: EntityId[]
  byeTypes: EncounterRecord['byeType'][]
}

function buildColorState(
  participantId: EntityId,
  encounters: readonly EncounterRecord[],
  rounds: readonly HistoryRound[],
  mode: 'INDIVIDUAL' | 'TEAM'
): ColorState {
  const colorHistory: Color[] = []
  const opponentIds: EntityId[] = []
  const byeTypes: EncounterRecord['byeType'][] = []

  for (const encounter of encounters) {
    byeTypes.push(encounter.byeType)

    if (encounter.byeType === 'NONE' && encounter.opponentId !== null) {
      if (!opponentIds.includes(encounter.opponentId)) {
        opponentIds.push(encounter.opponentId)
      }
    }
  }

  for (const round of rounds) {
    const matches = [...round.matches].sort(
      (left, right) => left.tableNumber - right.tableNumber
    )

    for (const match of matches) {
      if (match.byeType !== 'NONE' || match.blackEntityId === null) {
        continue
      }

      const games = match.games ?? []

      if (mode === 'INDIVIDUAL') {
        const result = match.result ?? 'PENDING'

        // Forfeits never enter the colour history; a pending pairing still
        // carries the colours that were assigned to the board.
        if (result === '1F-0F' || result === '0F-1F' || result === '0F-0F') {
          continue
        }
      } else if (
        games.length === 0 ||
        games.every((game) => game.result === '0F-0F')
      ) {
        // A team double forfeit has no played board and therefore no colours.
        continue
      }

      if (match.whiteEntityId === participantId) {
        colorHistory.push('W')
      } else if (match.blackEntityId === participantId) {
        colorHistory.push('B')
      }
    }
  }

  return { colorHistory, opponentIds, byeTypes }
}

/**
 * Rebuilds the pairing participants and the live standings from persisted
 * source data. Nothing is cached between calls, so a corrected result changes
 * every later score, colour history and floating direction.
 */
export function buildRoundHistory(input: RoundHistoryInput): RoundHistoryOutcome {
  const includedRounds = input.rounds
    .filter(
      (round) => round.status !== 'DRAFT' && round.roundNumber < input.roundNumber
    )
    .sort((left, right) => left.roundNumber - right.roundNumber)
  const throughRound =
    includedRounds.length === 0
      ? 0
      : includedRounds[includedRounds.length - 1].roundNumber
  const standings = calculateStandings(
    {
      participants: input.participants.map((participant) => ({
        id: participant.id,
        tpn: participant.tpn,
        displayName: participant.displayName
      })),
      rounds: includedRounds.map((round) => ({
        roundNumber: round.roundNumber,
        matches: round.matches
      })),
      config: input.standingsConfig
    },
    throughRound
  )

  if (!standings.ok) {
    return { ok: false, error: standings.error }
  }

  const rowsById = new Map(
    standings.result.rows.map((row) => [row.entityId, row])
  )
  const roundPoints = buildRoundPoints(standings.result.rows, includedRounds, input.standingsConfig.mode)
  const before = cumulativeBefore(input.participants, roundPoints)

  const pairingParticipants: PairingParticipant[] = input.participants
    .map((participant) => {
      const row = rowsById.get(participant.id)

      if (row === undefined) {
        throw new Error(`Standings lost participant ${participant.id}`)
      }

      const encounters = orderedEncounters(row)
      const colors = buildColorState(
        participant.id,
        encounters,
        includedRounds,
        input.standingsConfig.mode
      )
      const hasPairingBye = encounters.some(
        (encounter) => encounter.byeType === 'PAIRING_BYE'
      )
      const hasForfeitWin = encounters.some((encounter) => {
        if (input.standingsConfig.mode === 'TEAM') {
          return (
            encounter.byeType === 'FORFEIT' &&
            (encounter.ownMatchPointsX2 ?? 0) > 0
          )
        }

        return (
          encounter.origin === 'FORFEIT' && encounter.ownGamePointsX2 > 0
        )
      })

      return {
        id: participant.id,
        tpn: participant.tpn,
        scoreX2: row.scoreX2,
        colorHistory: colors.colorHistory,
        opponentIds: colors.opponentIds,
        lastFloat: lastFloatOf(participant.id, encounters, before),
        hasPairingBye,
        hasForfeitWin,
        isActive: participant.isActive,
        isWithdrawn: participant.isWithdrawn,
        pausedRounds: participant.pausedRounds,
        entryRound: participant.entryRound
      }
    })
    .sort((left, right) => {
      if (left.tpn !== right.tpn) {
        return left.tpn - right.tpn
      }

      return left.id < right.id ? -1 : left.id > right.id ? 1 : 0
    })

  return {
    ok: true,
    pairingInput: {
      roundNumber: input.roundNumber,
      config: input.pairingConfig,
      participants: pairingParticipants
    },
    standings: standings.result
  }
}

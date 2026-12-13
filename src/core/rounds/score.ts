import {
  GAME_SCALES,
  MATCH_SCALES,
  boardGamePoints,
  individualUnplayedPointsX2,
  matchPointsFromGamePoints,
  teamUnplayedAwardX2
} from '../standings/scoring'
import type { MatchScore, MatchScoreInput } from './types'

function zero(): MatchScore {
  return {
    whiteMatchPointsX2: 0,
    blackMatchPointsX2: 0,
    whiteBoardPointsX2: 0,
    blackBoardPointsX2: 0,
    pending: false
  }
}

/**
 * Recomputes the cached match totals from source data. It reuses the exact
 * scoring helpers used by the standings engine, so the cache can never apply a
 * different interpretation of a bye, forfeit or team match.
 */
export function scoreMatch(input: MatchScoreInput): MatchScore {
  const gameScale = GAME_SCALES[input.scoringGame]
  const matchScale = MATCH_SCALES[input.scoringMatch]

  if (input.byeType !== 'NONE') {
    const winnerId =
      input.forfeitWinnerEntityId ??
      (input.byeType === 'FORFEIT' && input.blackEntityId !== null
        ? null
        : input.whiteEntityId)

    if (winnerId === null) {
      return zero()
    }

    const winnerIsWhite = winnerId === input.whiteEntityId

    if (input.mode === 'INDIVIDUAL') {
      const points =
        input.byeType === 'REQUESTED_BYE' &&
        input.requestedByePointsX2 !== undefined
          ? input.requestedByePointsX2
          : individualUnplayedPointsX2(
              input.byeType,
              input.byePointsMode,
              gameScale
            )

      return {
        whiteMatchPointsX2: winnerIsWhite ? points : 0,
        blackMatchPointsX2: winnerIsWhite ? 0 : points,
        whiteBoardPointsX2: winnerIsWhite ? points : 0,
        blackBoardPointsX2: winnerIsWhite ? 0 : points,
        pending: false
      }
    }

    if (
      input.byeType === 'REQUESTED_BYE' &&
      input.requestedByePointsX2 !== undefined
    ) {
      return {
        whiteMatchPointsX2: winnerIsWhite ? input.requestedByePointsX2 : 0,
        blackMatchPointsX2: winnerIsWhite ? 0 : input.requestedByePointsX2,
        whiteBoardPointsX2: 0,
        blackBoardPointsX2: 0,
        pending: false
      }
    }

    const award = teamUnplayedAwardX2(
      input.byeType,
      input.byePointsMode,
      input.boardsPerTeam,
      gameScale,
      matchScale
    )

    return {
      whiteMatchPointsX2: winnerIsWhite ? award.matchPointsX2 : 0,
      blackMatchPointsX2: winnerIsWhite ? 0 : award.matchPointsX2,
      whiteBoardPointsX2: winnerIsWhite ? award.boardPointsX2 : 0,
      blackBoardPointsX2: winnerIsWhite ? 0 : award.boardPointsX2,
      pending: false
    }
  }

  if (input.mode === 'INDIVIDUAL') {
    const points = boardGamePoints(input.result ?? 'PENDING', gameScale)

    return {
      whiteMatchPointsX2: points.whiteX2,
      blackMatchPointsX2: points.blackX2,
      whiteBoardPointsX2: points.whiteX2,
      blackBoardPointsX2: points.blackX2,
      pending: points.pending
    }
  }

  const games = [...(input.games ?? [])].sort(
    (left, right) => left.boardNumber - right.boardNumber
  )

  if (games.length === 0) {
    return {
      whiteMatchPointsX2: 0,
      blackMatchPointsX2: 0,
      whiteBoardPointsX2: 0,
      blackBoardPointsX2: 0,
      pending: true
    }
  }

  let whiteBoardPointsX2 = 0
  let blackBoardPointsX2 = 0
  let pending = false
  let doubleForfeits = 0

  for (const game of games) {
    const points = boardGamePoints(game.result, gameScale)
    const homeIsWhite = game.boardNumber % 2 === 1

    if (homeIsWhite) {
      whiteBoardPointsX2 += points.whiteX2
      blackBoardPointsX2 += points.blackX2
    } else {
      whiteBoardPointsX2 += points.blackX2
      blackBoardPointsX2 += points.whiteX2
    }

    if (points.pending) {
      pending = true
    }

    if (game.result === '0F-0F') {
      doubleForfeits += 1
    }
  }

  const decided = !pending && doubleForfeits !== games.length
  const matchPoints = matchPointsFromGamePoints(
    whiteBoardPointsX2,
    blackBoardPointsX2,
    matchScale,
    decided
  )

  return {
    whiteMatchPointsX2: matchPoints.whiteX2,
    blackMatchPointsX2: matchPoints.blackX2,
    whiteBoardPointsX2,
    blackBoardPointsX2,
    pending
  }
}

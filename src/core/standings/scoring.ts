import type { GameResult } from '../types'
import type { ScoringGame, ScoringMatch } from './types'

/**
 * Points awarded by one scale. All values are integer half-points.
 */
export interface ScoreScale {
  readonly winX2: number
  readonly drawX2: number
}

export const GAME_SCALES: Readonly<Record<ScoringGame, ScoreScale>> = Object.freeze({
  '1-0.5-0': Object.freeze({ winX2: 2, drawX2: 1 }),
  '3-1-0': Object.freeze({ winX2: 6, drawX2: 2 })
})

export const MATCH_SCALES: Readonly<Record<ScoringMatch, ScoreScale>> = Object.freeze({
  '2-1-0': Object.freeze({ winX2: 4, drawX2: 2 }),
  '3-1-0': Object.freeze({ winX2: 6, drawX2: 2 })
})

export interface BoardGamePoints {
  readonly whiteX2: number
  readonly blackX2: number
  readonly overTheBoard: boolean
  readonly forfeit: boolean
  readonly pending: boolean
  /** False for a double forfeit, which awards no board points. */
  readonly decided: boolean
}

/**
 * Converts a recorded board result into integer points for both colours.
 * Forfeit results are converted to the configured game scale but are marked
 * `overTheBoard: false` so WIN/BWG never count them.
 */
export function boardGamePoints(result: GameResult, scale: ScoreScale): BoardGamePoints {
  switch (result) {
    case '1-0':
      return {
        whiteX2: scale.winX2,
        blackX2: 0,
        overTheBoard: true,
        forfeit: false,
        pending: false,
        decided: true
      }
    case '0-1':
      return {
        whiteX2: 0,
        blackX2: scale.winX2,
        overTheBoard: true,
        forfeit: false,
        pending: false,
        decided: true
      }
    case '1/2-1/2':
      return {
        whiteX2: scale.drawX2,
        blackX2: scale.drawX2,
        overTheBoard: true,
        forfeit: false,
        pending: false,
        decided: true
      }
    case '1F-0F':
      return {
        whiteX2: scale.winX2,
        blackX2: 0,
        overTheBoard: false,
        forfeit: true,
        pending: false,
        decided: true
      }
    case '0F-1F':
      return {
        whiteX2: 0,
        blackX2: scale.winX2,
        overTheBoard: false,
        forfeit: true,
        pending: false,
        decided: true
      }
    case '0F-0F':
      return {
        whiteX2: 0,
        blackX2: 0,
        overTheBoard: false,
        forfeit: true,
        pending: false,
        decided: false
      }
    case 'PENDING':
    case 'BYE':
    default:
      return {
        whiteX2: 0,
        blackX2: 0,
        overTheBoard: false,
        forfeit: false,
        pending: true,
        decided: false
      }
  }
}

export interface MatchPoints {
  readonly whiteX2: number
  readonly blackX2: number
  /** False when the match has no recorded board result and no match points are awarded. */
  readonly decided: boolean
}

/**
 * Team match points are derived from the two game-point totals: greater total
 * wins, equal totals draw, lower total loses.
 */
export function matchPointsFromGamePoints(
  whiteGamePointsX2: number,
  blackGamePointsX2: number,
  scale: ScoreScale,
  decided: boolean
): MatchPoints {
  if (!decided) {
    return { whiteX2: 0, blackX2: 0, decided: false }
  }

  if (whiteGamePointsX2 > blackGamePointsX2) {
    return { whiteX2: scale.winX2, blackX2: 0, decided: true }
  }

  if (blackGamePointsX2 > whiteGamePointsX2) {
    return { whiteX2: 0, blackX2: scale.winX2, decided: true }
  }

  return { whiteX2: scale.drawX2, blackX2: scale.drawX2, decided: true }
}

/**
 * Individual points awarded for an unplayed match. Pairing byes are fixed at
 * one point, requested byes use the configured mode and scheduled byes are
 * worth zero. A forfeit win is converted to the game scale.
 */
export function individualUnplayedPointsX2(
  byeType: 'PAIRING_BYE' | 'REQUESTED_BYE' | 'SCHEDULED_BYE' | 'FORFEIT',
  byePointsMode: 0 | 0.5,
  gameScale: ScoreScale
): number {
  switch (byeType) {
    case 'PAIRING_BYE':
      return 2
    case 'REQUESTED_BYE':
      return byePointsMode === 0.5 ? 1 : 0
    case 'SCHEDULED_BYE':
      return 0
    case 'FORFEIT':
      return gameScale.winX2
  }
}

export interface TeamUnplayedAwardX2 {
  readonly matchPointsX2: number
  readonly boardPointsX2: number
}

/**
 * Team points awarded for an unplayed match.
 *
 * - pairing bye: fixed 2 match points and `boardsPerTeam / 2` game points,
 *   independently of the selected scales;
 * - requested bye: 0 or 0.5 match points and zero game points;
 * - scheduled bye: zero;
 * - match-level forfeit: a match win and every board won, converted to scale.
 */
export function teamUnplayedAwardX2(
  byeType: 'PAIRING_BYE' | 'REQUESTED_BYE' | 'SCHEDULED_BYE' | 'FORFEIT',
  byePointsMode: 0 | 0.5,
  boardsPerTeam: number,
  gameScale: ScoreScale,
  matchScale: ScoreScale
): TeamUnplayedAwardX2 {
  switch (byeType) {
    case 'PAIRING_BYE':
      return {
        matchPointsX2: 4,
        boardPointsX2: boardsPerTeam
      }
    case 'REQUESTED_BYE':
      return {
        matchPointsX2: byePointsMode === 0.5 ? 1 : 0,
        boardPointsX2: 0
      }
    case 'SCHEDULED_BYE':
      return {
        matchPointsX2: 0,
        boardPointsX2: 0
      }
    case 'FORFEIT':
      return {
        matchPointsX2: matchScale.winX2,
        boardPointsX2: boardsPerTeam * gameScale.winX2
      }
  }
}

export function isForfeitResult(result: GameResult): boolean {
  return result === '1F-0F' || result === '0F-1F' || result === '0F-0F'
}

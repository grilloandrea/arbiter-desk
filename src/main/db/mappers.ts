import type {
  Gender,
  InitialColor,
  InitialRankingRule,
  PairingSystem,
  PlayerRecord,
  RoundStatus,
  RoundSummary,
  ScoringGame,
  ScoringMatch,
  TeamRecord,
  TieBreakCode,
  TitleCategory,
  TournamentMode,
  TournamentRecord,
  TournamentStatus
} from '../../shared/domain'

export interface TournamentRow {
  id: string
  name: string
  mode: string
  pairing_system: string
  pairing_ruleset: string
  tiebreak_ruleset: string
  round_robin_cycles: number
  total_rounds: number
  boards_per_team: number
  enforce_board_order: number
  scoring_game: string
  scoring_match: string
  initial_ranking_rule: string
  initial_seed: string | null
  initial_color: string
  tie_breaks: string
  bye_points_mode: number
  category_reference_year: number | null
  status: string
  revision: number
  created_at: string
  updated_at: string
}

export interface TeamRow {
  id: string
  tournament_id: string
  tpn: number
  name: string
  club: string | null
  average_elo: number
  average_elo_sum: number
  average_elo_count: number
  is_withdrawn: number
  paused_rounds: string
  created_at: string
}

export interface PlayerRow {
  id: string
  tournament_id: string
  team_id: string | null
  tpn: number | null
  roster_order: number | null
  first_name: string
  last_name: string
  gender: string
  birth_year: number | null
  title_category: string
  elo_fide: number
  elo_fsi: number
  federation: string
  fide_id: string | null
  is_active: number
  paused_rounds: string
  created_at: string
  updated_at: string
}

export interface RoundSummaryRow {
  id: string
  round_number: number
  status: string
  match_count: number
  generated_at: string | null
  published_at: string | null
  completed_at: string | null
}

export function parsePausedRounds(value: string, context: string): number[] {
  let parsed: unknown

  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`Invalid paused_rounds JSON for ${context}`)
  }

  if (!Array.isArray(parsed) || parsed.some((entry) => !Number.isInteger(entry) || entry < 1)) {
    throw new Error(`paused_rounds must be an array of positive integers for ${context}`)
  }

  return [...new Set(parsed as number[])].sort((left, right) => left - right)
}

export function parseTieBreaks(value: string): TieBreakCode[] {
  let parsed: unknown

  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error('Invalid tie_breaks JSON')
  }

  const allowed = new Set<TieBreakCode>(['BH-C1', 'BH', 'SB', 'GP', 'DE', 'WIN', 'BWG'])

  if (!Array.isArray(parsed)) {
    throw new Error('tie_breaks must be a JSON array')
  }

  const result: TieBreakCode[] = []
  const seen = new Set<string>()

  for (const entry of parsed) {
    if (typeof entry !== 'string' || !allowed.has(entry as TieBreakCode)) {
      throw new Error(`Unknown tie-break code: ${String(entry)}`)
    }

    if (seen.has(entry)) {
      throw new Error(`Duplicate tie-break code: ${entry}`)
    }

    seen.add(entry)
    result.push(entry as TieBreakCode)
  }

  return result
}

export function mapTournamentRow(row: TournamentRow): TournamentRecord {
  return {
    id: row.id,
    name: row.name,
    mode: row.mode as TournamentMode,
    pairingSystem: row.pairing_system as PairingSystem,
    pairingRuleset: row.pairing_ruleset,
    tiebreakRuleset: row.tiebreak_ruleset,
    roundRobinCycles: row.round_robin_cycles === 2 ? 2 : 1,
    totalRounds: row.total_rounds,
    boardsPerTeam: row.boards_per_team,
    enforceBoardOrder: row.enforce_board_order === 1,
    scoringGame: row.scoring_game as ScoringGame,
    scoringMatch: row.scoring_match as ScoringMatch,
    initialRankingRule: row.initial_ranking_rule as InitialRankingRule,
    initialSeed: row.initial_seed,
    initialColor: row.initial_color as InitialColor,
    tieBreaks: parseTieBreaks(row.tie_breaks),
    byePointsMode: row.bye_points_mode === 0.5 ? 0.5 : 0,
    categoryReferenceYear: row.category_reference_year,
    status: row.status as TournamentStatus,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function mapTeamRow(row: TeamRow): TeamRecord {
  return {
    id: row.id,
    tournamentId: row.tournament_id,
    tpn: row.tpn,
    name: row.name,
    club: row.club,
    averageElo: row.average_elo,
    averageEloSum: row.average_elo_sum,
    averageEloCount: row.average_elo_count,
    isWithdrawn: row.is_withdrawn === 1,
    pausedRounds: parsePausedRounds(row.paused_rounds, `team ${row.id}`),
    createdAt: row.created_at
  }
}

export function mapPlayerRow(row: PlayerRow): PlayerRecord {
  return {
    id: row.id,
    tournamentId: row.tournament_id,
    teamId: row.team_id,
    tpn: row.tpn,
    rosterOrder: row.roster_order,
    firstName: row.first_name,
    lastName: row.last_name,
    gender: row.gender as Gender,
    birthYear: row.birth_year,
    titleCategory: row.title_category as TitleCategory,
    eloFide: row.elo_fide,
    eloFsi: row.elo_fsi,
    federation: row.federation,
    fideId: row.fide_id,
    isActive: row.is_active === 1,
    pausedRounds: parsePausedRounds(row.paused_rounds, `player ${row.id}`),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export function mapRoundSummaryRow(row: RoundSummaryRow): RoundSummary {
  return {
    id: row.id,
    roundNumber: row.round_number,
    status: row.status as RoundStatus,
    matchCount: row.match_count,
    generatedAt: row.generated_at,
    publishedAt: row.published_at,
    completedAt: row.completed_at
  }
}

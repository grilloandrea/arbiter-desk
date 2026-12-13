import type {
  StandingsConfig,
  StandingsInput,
  StandingsOutcome,
  StandingsWarning
} from './types'
import { validateStandingsInput } from './validation'
import { buildLedgers } from './ledger'
import { computeTieBreaks } from './tiebreaks'
import { rankEntries } from './ranking'

export const STANDINGS_ENGINE_VERSION = '0.1.0'
export const TIEBREAK_RULESET = 'SIMPLIFIED_C07_V1'

function configWarnings(config: StandingsConfig): StandingsWarning[] {
  const warnings: StandingsWarning[] = []

  if (
    config.pairingSystem === 'ROUND_ROBIN' &&
    config.tieBreaks.some((code) => code === 'BH' || code === 'BH-C1')
  ) {
    warnings.push({
      code: 'BUCHHOLZ_IN_ROUND_ROBIN',
      severity: 'WARNING',
      message:
        'Buchholz is not recommended for a round robin; the configured criterion is applied as requested.',
      entityIds: []
    })
  }

  if (config.mode === 'INDIVIDUAL' && config.tieBreaks.includes('GP')) {
    warnings.push({
      code: 'GP_IGNORED_IN_INDIVIDUAL',
      severity: 'INFO',
      message:
        'GP is a team-only criterion and is skipped in individual standings instead of being set to zero.',
      entityIds: []
    })
  }

  return warnings
}

function warningKey(warning: StandingsWarning): string {
  return `${warning.code}\u0000${warning.message}\u0000${warning.entityIds.join('\u0000')}`
}

function mergeWarnings(warnings: readonly StandingsWarning[]): StandingsWarning[] {
  const seen = new Set<string>()
  const unique: StandingsWarning[] = []

  for (const warning of warnings) {
    const key = warningKey(warning)

    if (!seen.has(key)) {
      seen.add(key)
      unique.push(warning)
    }
  }

  return unique.sort((left, right) => {
    const codeOrder = left.code < right.code ? -1 : left.code > right.code ? 1 : 0

    if (codeOrder !== 0) {
      return codeOrder
    }

    const messageOrder =
      left.message < right.message ? -1 : left.message > right.message ? 1 : 0

    if (messageOrder !== 0) {
      return messageOrder
    }

    return left.entityIds.join('\u0000') < right.entityIds.join('\u0000') ? -1 : 1
  })
}

/**
 * Pure standings calculation.
 *
 * All primary scores are rebuilt from source results on every call, then the
 * opponent-dependent values (BH, BH-C1, SB, DE) are derived from those scores.
 * `throughRound` limits the snapshot to a live standing; opponent scores are
 * the scores at the end of the last included round.
 *
 * The function never caches and never mutates its input.
 */
export function calculateStandings(
  input: StandingsInput,
  throughRound?: number | null
): StandingsOutcome {
  const validation = validateStandingsInput(input, throughRound)

  if (!validation.ok) {
    return { ok: false, error: validation.error }
  }

  const { input: validatedInput, requestedThroughRound, lastIncludedRound, includedRounds } =
    validation.value
  const config = validatedInput.config
  const ledger = buildLedgers(
    validatedInput.participants,
    includedRounds,
    config
  )
  const tieBreaks = computeTieBreaks(ledger.entryList, config)
  const ranked = rankEntries(ledger.entryList, config, tieBreaks)

  return {
    ok: true,
    result: {
      mode: config.mode,
      throughRound: requestedThroughRound,
      lastIncludedRound,
      rows: ranked.rows,
      trace: ranked.trace,
      warnings: mergeWarnings([...ledger.warnings, ...configWarnings(config)]),
      engineVersion: STANDINGS_ENGINE_VERSION,
      ruleset: TIEBREAK_RULESET
    }
  }
}

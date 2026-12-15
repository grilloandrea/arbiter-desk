import type { RoundStandingsView } from '@shared/domain'
import { tieBreakLabel } from '../../lib/format'
import { standingsWarningMessage } from '../../lib/labels'
import { Badge, EmptyState, Panel } from '../../components/ui'

function formatValue(value: number | null, scale: 1 | 2 | 4): string {
  if (value === null) {
    return '—'
  }

  if (scale === 1) {
    return String(value)
  }

  const points = value / scale
  return Number.isInteger(points)
    ? points.toFixed(1)
    : points.toFixed(scale === 2 ? 1 : 2)
}

export function StandingsTable({
  standings,
  compact = false
}: {
  standings: RoundStandingsView | null
  compact?: boolean
}): JSX.Element {
  if (standings === null || standings.rows.length === 0) {
    return (
      <EmptyState
        title="Nessuna classifica"
        body="Pubblica un turno e inserisci i risultati per vedere la classifica."
      />
    )
  }

  const team = standings.rows[0]?.matchPointsX2 !== null && standings.rows[0]?.matchPointsX2 !== undefined
  const codes =
    standings.rows[0]?.tieBreaks
      .map((tieBreak) => tieBreak.code)
      .filter((code) => team || code !== 'GP') ?? []

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Badge tone="sky">Aggiornata al turno {standings.throughRound ?? '—'}</Badge>
      </div>

      <div className={`overflow-auto rounded-xl border border-white/5 ${compact ? 'max-h-[38vh]' : 'max-h-[62vh]'}`}>
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-surface-900/95 text-[10px] uppercase tracking-[0.12em] text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Pos</th>
              <th className="px-3 py-2.5">{team ? 'Squadra' : 'Giocatore'}</th>
              <th className="px-3 py-2.5 text-right">{team ? 'Punti incontro' : 'Punti'}</th>
              {team ? <th className="px-3 py-2.5 text-right">Punti scacchiere</th> : null}
              <th className="whitespace-nowrap px-3 py-2.5 text-right">V / P / S</th>
              {codes.map((code) => (
                <th key={code} className="px-3 py-2.5 text-right">
                  {tieBreakLabel(code)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {standings.rows.map((row) => (
              <tr
                key={row.entityId}
                className="bg-surface-950/20 transition hover:bg-white/[0.025]"
              >
                <td className="numeric px-3 py-2 text-xs text-slate-300">
                  {row.rank}
                  {row.exAequo ? <span className="ml-1 text-[9px] text-amber-300">=</span> : null}
                </td>
                <td className="px-3 py-2 text-xs text-slate-100">
                  <span className="numeric mr-2 text-[10px] text-slate-500">{row.tpn}</span>
                  {row.displayName}
                </td>
                <td className="numeric px-3 py-2 text-right text-xs font-medium text-emerald-200">
                  {formatValue(row.scoreX2, 2)}
                </td>
                {team ? (
                  <td className="numeric px-3 py-2 text-right text-xs text-slate-300">
                    {formatValue(row.gamePointsX2, 2)}
                  </td>
                ) : null}
                <td className="numeric whitespace-nowrap px-3 py-2 text-right text-[11px] text-slate-400">
                  {row.wins} / {row.draws} / {row.losses}
                </td>
                {row.tieBreaks
                  .filter((tieBreak) => team || tieBreak.code !== 'GP')
                  .map((tieBreak) => (
                    <td
                      key={tieBreak.code}
                      className="numeric px-3 py-2 text-right text-[11px] text-slate-400"
                    >
                      {tieBreak.applicable
                        ? formatValue(tieBreak.value, tieBreak.scale)
                        : '—'}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {standings.warnings.length === 0 ? null : (
        <div className="flex flex-wrap gap-2">
          {standings.warnings.map((warning) => (
            <span
              key={`${warning.code}-${warning.message}`}
              className="rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-[10px] leading-4 text-amber-200"
            >
              {standingsWarningMessage(warning.code, warning.message)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function StandingsPanelBody({
  standings
}: {
  standings: RoundStandingsView | null
}): JSX.Element {
  return (
    <Panel className="p-5">
      <h2 className="text-base font-semibold tracking-tight text-white">Classifica</h2>
      <div className="mt-4">
        <StandingsTable standings={standings} />
      </div>
    </Panel>
  )
}

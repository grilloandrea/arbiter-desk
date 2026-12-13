import { useEffect, useState } from 'react'
import type { RoundStandingsView } from '@shared/domain'
import { unwrap } from '../../lib/format'
import { Panel } from '../../components/ui'
import { useWorkspace } from './workspaceContext'
import { StandingsTable } from './StandingsTable'

export function StandingsPanel(): JSX.Element {
  const { snapshot } = useWorkspace()
  const [standings, setStandings] = useState<RoundStandingsView | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      try {
        const state = unwrap(await window.arbiterDesk.rounds.getState({}))
        if (!cancelled) {
          setStandings(state.standings)
          setError(null)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Errore sconosciuto')
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [snapshot.tournament.revision])

  return (
    <Panel className="p-5">
      <h2 className="text-base font-semibold tracking-tight text-white">
        Classifica generale
      </h2>
      <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-500">
        Ogni valore è ricalcolato da zero dai risultati sorgente, fino all’ultimo turno
        pubblicato o completato. Non esistono cache autorevoli: una correzione storica
        aggiorna immediatamente tutte le posizioni.
      </p>

      {error === null ? null : (
        <p
          role="alert"
          className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </p>
      )}

      <div className="mt-4">
        <StandingsTable standings={standings} />
      </div>
    </Panel>
  )
}

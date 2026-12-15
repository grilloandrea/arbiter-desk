import { useEffect, useState } from 'react'
import type { RoundStandingsView } from '@shared/domain'
import { unwrap } from '../../lib/format'
import { Panel } from '../../components/ui'
import { ErrorAlert } from '../../components/feedback'
import { useWorkspace } from './workspaceContext'
import { StandingsTable } from './StandingsTable'

export function StandingsPanel(): JSX.Element {
  const { snapshot } = useWorkspace()
  const [standings, setStandings] = useState<RoundStandingsView | null>(null)
  const [error, setError] = useState<unknown>(null)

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
          setError(loadError)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [snapshot.tournament.revision])

  return (
    <Panel className="p-5">
      <h2 className="text-base font-semibold tracking-tight text-white">Classifica</h2>

      <ErrorAlert error={error} className="mt-4" />

      <div className="mt-4">
        <StandingsTable standings={standings} />
      </div>
    </Panel>
  )
}

import { createContext, useContext } from 'react'
import type { TournamentSnapshot } from '@shared/domain'

export interface WorkspaceContextValue {
  readonly snapshot: TournamentSnapshot
  readonly refresh: () => Promise<void>
  readonly notify: (message: string, tone?: 'success' | 'error') => void
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext)

  if (value === null) {
    throw new Error('useWorkspace must be used inside WorkspaceContext')
  }

  return value
}

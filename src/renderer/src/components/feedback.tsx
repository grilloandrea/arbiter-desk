import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'
import { presentError } from '../lib/format'

export function ErrorAlert({
  error,
  className = ''
}: {
  error: unknown
  className?: string
}): JSX.Element | null {
  if (error === null || error === undefined) {
    return null
  }

  const { message, detail } = presentError(error)

  return (
    <div
      role="alert"
      className={`rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-xs leading-5 text-rose-200 ${className}`}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
        <span>{message}</span>
      </div>
      {detail === null ? null : (
        <details className="mt-2 text-[11px] text-rose-200/70">
          <summary className="cursor-pointer">Dettagli tecnici</summary>
          <p className="numeric mt-1 break-all">{detail}</p>
        </details>
      )}
    </div>
  )
}

export function TechnicalDetails({
  summary = 'Dettagli tecnici',
  children
}: {
  summary?: string
  children: ReactNode
}): JSX.Element {
  return (
    <details className="rounded-xl border border-white/5 bg-surface-950/40 px-3 py-2 text-[11px] leading-5 text-slate-400">
      <summary className="cursor-pointer select-none font-medium text-slate-300">
        {summary}
      </summary>
      <div className="mt-2 grid gap-1">{children}</div>
    </details>
  )
}

export function TechnicalRow({
  label,
  value
}: {
  label: string
  value: ReactNode
}): JSX.Element {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/5 py-1 last:border-b-0">
      <span className="text-slate-500">{label}</span>
      <span className="numeric break-all text-right text-slate-300">{value}</span>
    </div>
  )
}

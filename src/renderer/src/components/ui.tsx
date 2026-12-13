import { X } from 'lucide-react'
import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary:
    'border-emerald-400/30 bg-emerald-400/15 text-emerald-100 hover:border-emerald-300/50 hover:bg-emerald-400/20',
  secondary:
    'border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.07]',
  ghost:
    'border-transparent bg-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200',
  danger:
    'border-rose-400/30 bg-rose-400/10 text-rose-100 hover:border-rose-300/50 hover:bg-rose-400/15'
}

export function Button({
  variant = 'secondary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }): JSX.Element {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

export function Field({
  label,
  hint,
  children
}: {
  label: string
  hint?: string
  children: ReactNode
}): JSX.Element {
  return (
    <label className="grid gap-1.5">
      <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500">
        {label}
      </span>
      {children}
      {hint === undefined ? null : (
        <span className="text-[11px] leading-4 text-slate-600">{hint}</span>
      )}
    </label>
  )
}

const CONTROL =
  'w-full rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-400/40 focus:outline-none disabled:opacity-50'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input(props, ref) {
    return <input {...props} ref={ref} className={`${CONTROL} ${props.className ?? ''}`} />
  }
)

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>): JSX.Element {
  return <select {...props} className={`${CONTROL} ${props.className ?? ''}`} />
}

export function Checkbox({
  checked,
  onChange,
  label,
  hint
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint?: string
}): JSX.Element {
  return (
    <label className="flex items-start gap-2.5 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 rounded border-white/20 bg-surface-950 accent-emerald-400"
      />
      <span>
        <span className="block text-xs font-medium text-slate-200">{label}</span>
        {hint === undefined ? null : (
          <span className="mt-0.5 block text-[11px] leading-4 text-slate-600">{hint}</span>
        )}
      </span>
    </label>
  )
}

export function Badge({
  children,
  tone = 'neutral'
}: {
  children: ReactNode
  tone?: 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose'
}): JSX.Element {
  const tones: Record<string, string> = {
    neutral: 'border-white/10 bg-white/[0.04] text-slate-300',
    emerald: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200',
    amber: 'border-amber-400/20 bg-amber-400/10 text-amber-200',
    sky: 'border-sky-400/20 bg-sky-400/10 text-sky-200',
    rose: 'border-rose-400/20 bg-rose-400/10 text-rose-200'
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.12em] ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function Panel({
  children,
  className = ''
}: {
  children: ReactNode
  className?: string
}): JSX.Element {
  return (
    <section className={`rounded-2xl border border-white/10 bg-white/[0.025] ${className}`}>
      {children}
    </section>
  )
}

export function SectionTitle({
  title,
  description,
  action
}: {
  title: string
  description?: string
  action?: ReactNode
}): JSX.Element {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-white">{title}</h2>
        {description === undefined ? null : (
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">{description}</p>
        )}
      </div>
      {action}
    </div>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action
}: {
  icon?: ReactNode
  title: string
  body: string
  action?: ReactNode
}): JSX.Element {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-12 text-center">
      {icon === undefined ? null : <div className="text-slate-600">{icon}</div>}
      <h3 className="mt-3 text-sm font-semibold text-slate-200">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-slate-500">{body}</p>
      {action === undefined ? null : <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false
}: {
  title: string
  description?: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}): JSX.Element {
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        className={`max-h-[92vh] w-full overflow-hidden rounded-3xl border border-white/10 bg-surface-900 shadow-glow ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/5 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-white">{title}</h2>
            {description === undefined ? null : (
              <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white/5 hover:text-slate-200"
            aria-label="Chiudi"
          >
            <X size={16} />
          </button>
        </header>
        <div className="max-h-[calc(92vh-5rem)] overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  )
}

import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Lightbulb,
  List,
  Search
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  GUIDE_SECTIONS,
  searchGuide,
  type GuideBlock,
  type GuideSectionId
} from '../lib/guide'
import { Badge, Button, EmptyState, Field, Input, Modal, Panel, SectionTitle } from './ui'

export interface UserGuideProps {
  readonly onClose: () => void
  /** Opens directly on a section when the guide is invoked contextually. */
  readonly sectionId?: GuideSectionId
}

function GuideBlockView({ block }: { block: GuideBlock }): JSX.Element {
  switch (block.kind) {
    case 'paragraph':
      return <p className="text-xs leading-6 text-slate-300">{block.text}</p>

    case 'steps':
      return (
        <ol className="grid gap-2">
          {block.items.map((item, index) => (
            <li key={`${index}-${item}`} className="flex items-start gap-2.5">
              <span className="numeric mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-[10px] text-slate-400">
                {index + 1}
              </span>
              <span className="text-xs leading-5 text-slate-300">{item}</span>
            </li>
          ))}
        </ol>
      )

    case 'bullets':
      return (
        <ul className="grid gap-1.5">
          {block.items.map((item, index) => (
            <li key={`${index}-${item}`} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-2 h-1 w-1 shrink-0 rounded-full bg-emerald-300/80"
              />
              <span className="text-xs leading-5 text-slate-300">{item}</span>
            </li>
          ))}
        </ul>
      )

    case 'callout': {
      const warning = block.tone === 'warning'
      const Icon = warning ? AlertTriangle : Lightbulb

      return (
        <div
          role="note"
          className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${
            warning
              ? 'border-amber-400/20 bg-amber-400/10'
              : 'border-emerald-400/20 bg-emerald-400/10'
          }`}
        >
          <Icon
            aria-hidden="true"
            size={15}
            className={`mt-0.5 shrink-0 ${warning ? 'text-amber-300' : 'text-emerald-300'}`}
          />
          <div className="min-w-0">
            <p
              className={`text-xs font-semibold ${
                warning ? 'text-amber-100' : 'text-emerald-100'
              }`}
            >
              {block.title}
            </p>
            <p
              className={`mt-1 text-xs leading-5 ${
                warning ? 'text-amber-100/80' : 'text-emerald-100/80'
              }`}
            >
              {block.text}
            </p>
          </div>
        </div>
      )
    }

    case 'example':
      return (
        <div className="rounded-xl border border-sky-400/15 bg-sky-400/[0.05] px-4 py-3">
          <Badge tone="sky">{block.title}</Badge>
          <p className="mt-2 text-xs leading-5 text-slate-300">{block.text}</p>
        </div>
      )

    case 'keys':
      return (
        <div className="rounded-xl border border-white/10 bg-surface-950/45 px-4 py-3">
          <p className="text-xs font-semibold text-slate-200">{block.title}</p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {block.keys.map((key, index) => (
              <kbd
                key={`${index}-${key}`}
                className="inline-flex min-h-[1.75rem] min-w-[1.75rem] items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-2 py-1 text-[11px] font-semibold text-slate-100 shadow-sm"
              >
                {key}
              </kbd>
            ))}
          </div>
          <p className="mt-2.5 text-xs leading-5 text-slate-400">{block.description}</p>
        </div>
      )
  }
}

function sectionNumber(sectionId: GuideSectionId): number {
  return GUIDE_SECTIONS.findIndex((section) => section.id === sectionId) + 1
}

export function UserGuide({ onClose, sectionId }: UserGuideProps): JSX.Element {
  const [selectedId, setSelectedId] = useState<GuideSectionId | null>(sectionId ?? null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (sectionId === undefined) {
      return
    }

    setSelectedId(sectionId)
    setQuery('')
  }, [sectionId])

  const trimmedQuery = query.trim()
  const hasQuery = trimmedQuery !== ''
  const matches = useMemo(() => searchGuide(query), [query])
  const selectedSection =
    selectedId === null
      ? null
      : GUIDE_SECTIONS.find((section) => section.id === selectedId) ?? null
  const atIndex = !hasQuery && selectedSection === null

  const showIndex = (): void => {
    setSelectedId(null)
    setQuery('')
  }

  const openSection = (nextId: GuideSectionId): void => {
    setSelectedId(nextId)
    setQuery('')
  }

  const resultLabel =
    matches.length === 1 ? '1 sezione trovata' : `${matches.length} sezioni trovate`
  const viewKey = hasQuery
    ? `search:${trimmedQuery}`
    : selectedSection !== null
      ? `section:${selectedSection.id}`
      : 'index'

  return (
    <Modal
      title="Manuale utente"
      description="Guida pratica per organizzare e gestire un torneo. Tutto resta su questo computer."
      onClose={onClose}
      wide
    >
      <div className="grid gap-4">
        <div className="flex flex-col gap-3 border-b border-white/5 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="w-full sm:max-w-md">
            <Field label="Cerca nel manuale">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-600"
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Funzione, termine o comando…"
                  className="pl-9"
                />
              </div>
            </Field>
          </div>
          <Button
            variant="secondary"
            onClick={showIndex}
            disabled={atIndex}
            title="Mostra tutte le sezioni del manuale"
          >
            <List size={14} />
            Torna all’indice completo
          </Button>
        </div>

        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="min-w-0">
            <Panel className="p-2">
              <nav
                aria-label="Indice del manuale"
                className="grid max-h-[52vh] gap-1 overflow-y-auto p-1"
              >
                {GUIDE_SECTIONS.map((section, index) => {
                  const active = !hasQuery && selectedSection?.id === section.id

                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => openSection(section.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex items-start gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium leading-4 transition ${
                        active
                          ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-100'
                          : 'border-transparent text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                      }`}
                    >
                      <span className="numeric mt-0.5 text-[10px] text-slate-600">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span>{section.title}</span>
                    </button>
                  )
                })}
              </nav>
            </Panel>
          </aside>

          <section key={viewKey} className="min-w-0 max-h-[58vh] overflow-y-auto pr-1">
            <Panel className="p-5">
              {!hasQuery && selectedSection !== null ? (
                <>
                  <SectionTitle
                    title={selectedSection.title}
                    description={selectedSection.summary}
                    action={
                      <Badge tone="emerald">
                        Sezione {sectionNumber(selectedSection.id)} di {GUIDE_SECTIONS.length}
                      </Badge>
                    }
                  />
                  <div className="mt-5 grid gap-4">
                    {selectedSection.blocks.map((block, index) => (
                      <GuideBlockView key={`${selectedSection.id}-${index}`} block={block} />
                    ))}
                  </div>
                </>
              ) : hasQuery ? (
                <>
                  <SectionTitle
                    title="Risultati della ricerca"
                    description={`${resultLabel} per “${trimmedQuery}”. Scegli una sezione per leggerla.`}
                    action={<Badge tone="sky">{resultLabel}</Badge>}
                  />
                  {matches.length === 0 ? (
                    <div className="mt-4">
                      <EmptyState
                        icon={<Search size={28} strokeWidth={1.5} />}
                        title="Nessun risultato"
                        body="Nessuna sezione contiene questi termini. Prova con una parola diversa oppure torna all’indice completo."
                      />
                    </div>
                  ) : (
                    <div className="mt-4 grid gap-2">
                      {matches.map((match) => (
                        <button
                          key={match.section.id}
                          type="button"
                          onClick={() => openSection(match.section.id)}
                          className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-3 text-left transition hover:border-emerald-400/30 hover:bg-emerald-400/[0.06]"
                        >
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="numeric text-[10px] text-slate-600">
                              {String(sectionNumber(match.section.id)).padStart(2, '0')}
                            </span>
                            <span className="text-xs font-semibold text-slate-100">
                              {match.section.title}
                            </span>
                            {match.matchedTitle ? <Badge tone="emerald">Titolo</Badge> : null}
                          </span>
                          <span className="mt-1 block text-[11px] leading-5 text-slate-400">
                            {match.excerpt}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <SectionTitle
                    title="Indice completo"
                    description="Scegli una sezione dall’indice laterale, dalla ricerca o da questo elenco."
                    action={<Badge>{GUIDE_SECTIONS.length} sezioni</Badge>}
                  />
                  <div className="mt-4 grid gap-2 sm:grid-cols-2">
                    {GUIDE_SECTIONS.map((section, index) => (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => openSection(section.id)}
                        className="flex h-full flex-col rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-emerald-400/30 hover:bg-emerald-400/[0.06]"
                      >
                        <span className="flex items-start gap-2">
                          <span className="numeric mt-0.5 text-[10px] text-slate-600">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="text-xs font-semibold text-slate-100">
                            {section.title}
                          </span>
                        </span>
                        <span className="mt-1.5 text-[11px] leading-5 text-slate-500">
                          {section.summary}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </Panel>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={13} aria-hidden="true" />
            Manuale disponibile anche senza connessione.
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeft size={12} aria-hidden="true" />
            Esc chiude il manuale.
          </span>
        </div>
      </div>
    </Modal>
  )
}

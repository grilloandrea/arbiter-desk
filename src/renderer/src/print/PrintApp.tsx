import { useEffect, useState, type ReactNode } from 'react'
import type {
  PrintCrosstableDocument,
  PrintDocument,
  PrintPairingsDocument,
  PrintRosterDocument,
  PrintScoreSheetsDocument,
  PrintStandingsDocument
} from '@shared/print'
import { PRINT_DOCUMENT_LABELS } from '@shared/print'
import type { MatchByeType, RoundStatus, TieBreakCode } from '@shared/domain'

function formatGeneratedAt(value: string): string {
  try {
    return new Intl.DateTimeFormat('it-IT', {
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(value))
  } catch {
    return value
  }
}

function formatValue(value: number | null, scale: 1 | 2 | 4): string {
  if (value === null) {
    return '—'
  }

  if (scale === 1) {
    return String(value)
  }

  const points = value / scale

  if (Number.isInteger(points)) {
    return String(points)
  }

  return String(Number(points.toFixed(scale === 2 ? 1 : 2)))
}

function resultLabel(result: string | null): string {
  switch (result) {
    case '1-0':
      return '1–0'
    case '0-1':
      return '0–1'
    case '1/2-1/2':
      return '½–½'
    case '1F-0F':
      return '1F–0F'
    case '0F-1F':
      return '0F–1F'
    case '0F-0F':
      return '0F–0F'
    case 'BYE':
      return 'BYE'
    case 'PENDING':
    default:
      return '—'
  }
}

function pointsLabel(valueX2: number): string {
  if (valueX2 % 2 === 0) {
    return String(valueX2 / 2)
  }

  return (valueX2 / 2).toFixed(1).replace('.', ',')
}

function byeLabel(byeType: MatchByeType): string {
  switch (byeType) {
    case 'PAIRING_BYE':
      return 'Bye di abbinamento'
    case 'REQUESTED_BYE':
      return 'Bye richiesto'
    case 'SCHEDULED_BYE':
      return 'Bye programmato'
    case 'FORFEIT':
      return 'Forfait'
    default:
      return 'Bye'
  }
}

function roundStatusLabel(status: RoundStatus | null): string {
  if (status === 'DRAFT') return 'Bozza'
  if (status === 'PUBLISHED') return 'Pubblicato'
  if (status === 'COMPLETED') return 'Completato'
  return ''
}

function modeLabel(mode: 'INDIVIDUAL' | 'TEAM'): string {
  return mode === 'INDIVIDUAL' ? 'Individuale' : 'Squadre'
}

function pairingLabel(system: 'SWISS' | 'ROUND_ROBIN'): string {
  return system === 'SWISS' ? 'Svizzero' : 'Girone all’italiana'
}

function tieBreakHeader(code: TieBreakCode): string {
  const labels: Record<TieBreakCode, string> = {
    'BH-C1': 'BH-C1',
    BH: 'BH',
    SB: 'SB',
    GP: 'GP',
    DE: 'DE',
    WIN: 'WIN',
    BWG: 'BWG'
  }
  return labels[code]
}

function PageFrame({
  document,
  pageNumber,
  totalPages,
  subtitle,
  children
}: {
  document: PrintDocument
  pageNumber: number
  totalPages: number
  subtitle?: string
  children: ReactNode
}): JSX.Element {
  const meta = document.meta
  const headerMeta: string[] = [
    modeLabel(meta.mode),
    pairingLabel(meta.pairingSystem)
  ]

  if (meta.roundNumber !== null) {
    const status = roundStatusLabel(meta.roundStatus)
    headerMeta.push(`Turno ${meta.roundNumber}${status === '' ? '' : ` · ${status}`}`)
  }

  if (meta.throughRound !== null) {
    headerMeta.push(`Fino al turno ${meta.throughRound}`)
  }

  if (meta.filter.kind !== 'ALL') {
    headerMeta.push(`Filtro: ${meta.filterLabel ?? ''}`)
  }

  return (
    <section className="print-page">
      <header className="print-header">
        <div className="print-header-left">
          <div className="ph-tournament">{meta.tournamentName}</div>
          <div className="ph-doc">{PRINT_DOCUMENT_LABELS[document.kind]}</div>
          {subtitle === undefined ? null : (
            <div className="ph-subtitle">{subtitle}</div>
          )}
        </div>
        <div className="print-header-right">
          {headerMeta.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </header>
      <div className="print-content">{children}</div>
      <footer className="print-footer">
        <span>
          {meta.engineNote} · {formatGeneratedAt(meta.generatedAt)}
        </span>
        <span className="numeric">
          Pagina {pageNumber} / {totalPages}
        </span>
      </footer>
    </section>
  )
}

function RosterPrint({ document }: { document: PrintRosterDocument }): JSX.Element {
  const subtitle =
    document.meta.filter.kind === 'ALL'
      ? `${document.totalRows} iscritti`
      : `${document.totalRows} iscritti · filtro ${document.meta.filterLabel}`

  return (
    <>
      {document.pages.map((page) => (
        <PageFrame
          key={page.pageNumber}
          document={document}
          pageNumber={page.pageNumber}
          totalPages={page.totalPages}
          subtitle={subtitle}
        >
          {page.rows.length === 0 ? (
            <div className="empty-note">Nessun iscritto corrisponde al filtro selezionato.</div>
          ) : (
            <table>
              <colgroup>
                <col style={{ width: '6%' }} />
                <col style={{ width: '27%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '7%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '29%' }} />
                <col style={{ width: '15%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th className="right">TPN</th>
                  <th>Nome</th>
                  <th>Cat.</th>
                  <th>Fed.</th>
                  <th className="right">Elo</th>
                  <th>Squadra / Club</th>
                  <th>Fascia</th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map((row, index) => {
                  const teamClub =
                    row.teamName !== null && row.club !== null
                      ? `${row.teamName} (${row.club})`
                      : row.teamName ?? row.club ?? '—'
                  return (
                    <tr key={`${String(row.tpn)}-${row.name}-${String(index)}`}>
                      <td className="right numeric">{row.tpn ?? '—'}</td>
                      <td className="name-cell">
                        {row.name}
                        {row.rosterOrder !== null && document.meta.mode === 'TEAM' ? (
                          <span className="subtle numeric"> · sc. {row.rosterOrder}</span>
                        ) : null}
                      </td>
                      <td>{row.titleCategory}</td>
                      <td>{row.federation}</td>
                      <td className="right numeric">
                        {row.elo === null ? '—' : row.elo}
                      </td>
                      <td>
                        {teamClub}
                        {row.isWithdrawn ? <span className="subtle"> · ritirata</span> : null}
                      </td>
                      <td>{row.ageGroup}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </PageFrame>
      ))}
    </>
  )
}

function PairingsPrint({ document }: { document: PrintPairingsDocument }): JSX.Element {
  const round = document.meta.roundNumber

  return (
    <>
      {document.pages.map((page) => (
        <PageFrame
          key={page.pageNumber}
          document={document}
          pageNumber={page.pageNumber}
          totalPages={page.totalPages}
          subtitle={
            page.matches.length === 0
              ? `Turno ${round ?? '—'} · nessun abbinamento`
              : `Turno ${round ?? '—'} · ${document.meta.mode === 'TEAM' ? 'Casa / Ospite e scacchiere' : 'Bianco / Nero'}`
          }
        >
          {page.matches.length === 0 ? (
            <div className="empty-note">Nessun abbinamento per questo turno.</div>
          ) : (
            <div className="pairing-list">
              {page.matches.map((match) => {
                if (match.blackName === null) {
                  return (
                    <article key={match.tableNumber} className="pairing-card bye">
                      <div className="pairing-card-head">
                        <span className="pairing-table numeric">
                          Tavolo {match.tableNumber}
                        </span>
                        <span className="pairing-status">{byeLabel(match.byeType)}</span>
                      </div>
                      <div className="pairing-team-title">
                        <span>{match.whiteName}</span>
                        <span className="match-points">{byeLabel(match.byeType)}</span>
                      </div>
                    </article>
                  )
                }

                const isTeam = document.meta.mode === 'TEAM'

                return (
                  <article key={match.tableNumber} className="pairing-card">
                    <div className="pairing-card-head">
                      <span className="pairing-table numeric">
                        Tavolo {match.tableNumber}
                      </span>
                      <span className="pairing-status">
                        {match.isManual ? 'Abbinamento manuale' : 'Abbinamento'}
                        {match.byeType === 'FORFEIT' ? ' · forfait' : ''}
                      </span>
                    </div>
                    {isTeam ? (
                      <>
                        <div className="pairing-team-title">
                          <span>
                            <span className="subtle">Casa · </span>
                            {match.whiteName}
                          </span>
                          <span className="match-points numeric">
                            {pointsLabel(match.whiteMatchPointsX2)} –{' '}
                            {pointsLabel(match.blackMatchPointsX2)}
                          </span>
                          <span>
                            {match.blackName}
                            <span className="subtle"> · Ospite</span>
                          </span>
                        </div>
                        {match.games.length === 0 ? (
                          <div className="table-note">Nessuna scacchiera registrata.</div>
                        ) : (
                          <table className="pairing-boards">
                            <colgroup>
                              <col style={{ width: '8%' }} />
                              <col style={{ width: '41%' }} />
                              <col style={{ width: '41%' }} />
                              <col style={{ width: '10%' }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th className="center">Sc.</th>
                                <th>Bianco</th>
                                <th>Nero</th>
                                <th className="center">Ris.</th>
                              </tr>
                            </thead>
                            <tbody>
                              {match.games.map((game) => (
                                <tr key={game.boardNumber}>
                                  <td className="center numeric">{game.boardNumber}</td>
                                  <td>{game.whiteName ?? 'Vacante'}</td>
                                  <td>{game.blackName ?? 'Vacante'}</td>
                                  <td className="center numeric">
                                    {resultLabel(game.result)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </>
                    ) : (
                      <div className="pairing-line">
                        <span className="player">
                          <span className="color-label">B</span>
                          {match.whiteName}
                        </span>
                        <span
                          className={`result numeric ${
                            match.result === null || match.result === 'PENDING'
                              ? 'pending'
                              : ''
                          }`}
                        >
                          {resultLabel(match.result)}
                        </span>
                        <span className="player away">
                          {match.blackName}
                          <span className="color-label">N</span>
                        </span>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </PageFrame>
      ))}
    </>
  )
}

function ScoreSheetsPrint({
  document
}: {
  document: PrintScoreSheetsDocument
}): JSX.Element {
  const isTeam = document.meta.mode === 'TEAM'

  return (
    <>
      {document.pages.map((page) => (
        <PageFrame
          key={page.pageNumber}
          document={document}
          pageNumber={page.pageNumber}
          totalPages={page.totalPages}
          subtitle={`Turno ${document.meta.roundNumber ?? '—'} · segnapunti ritagliabili (risultati in bianco)`}
        >
          {page.cards.length === 0 ? (
            <div className="empty-note">Nessun tavolo da stampare per questo turno.</div>
          ) : (
            <div className={`score-grid ${isTeam ? 'team' : 'individual'}`}>
              {page.cards.map((card) => (
                <article key={card.tableNumber} className="score-card">
                  <div className="score-card-head">
                    <span className="score-card-tournament">
                      {document.meta.tournamentName}
                    </span>
                    <span className="score-card-round numeric">
                      Turno {card.roundNumber} · Tavolo {card.tableNumber}
                    </span>
                  </div>
                  <div className="score-card-names">
                    <span className="home">{card.whiteName}</span>
                    <span className="vs">{isTeam ? 'Casa · Ospite' : 'Bianco · Nero'}</span>
                    <span className="away">{card.blackName ?? '—'}</span>
                  </div>
                  {isTeam ? (
                    card.boards.length === 0 ? (
                      <div className="table-note">Nessuna scacchiera registrata.</div>
                    ) : (
                      <table className="score-boards">
                        <colgroup>
                          <col style={{ width: '8%' }} />
                          <col style={{ width: '37%' }} />
                          <col style={{ width: '37%' }} />
                          <col style={{ width: '18%' }} />
                        </colgroup>
                        <thead>
                          <tr>
                            <th className="center">Sc.</th>
                            <th>Bianco</th>
                            <th>Nero</th>
                            <th className="center">Risultato</th>
                          </tr>
                        </thead>
                        <tbody>
                          {card.boards.map((board) => (
                            <tr key={board.boardNumber}>
                              <td className="center numeric">{board.boardNumber}</td>
                              <td>{board.whiteName ?? 'Vacante'}</td>
                              <td>{board.blackName ?? 'Vacante'}</td>
                              <td className="center">
                                <span className="result-space" aria-label="spazio risultato" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )
                  ) : null}
                  <div className="score-result-row">
                    <div className="score-boxes">
                      <span className="score-box" aria-label="punti casa o bianco" />
                      <span>–</span>
                      <span className="score-box" aria-label="punti ospite o nero" />
                    </div>
                    <div className="score-options">
                      <span className="score-option">
                        <span className="score-check" />
                        1–0
                      </span>
                      <span className="score-option">
                        <span className="score-check" />
                        ½–½
                      </span>
                      <span className="score-option">
                        <span className="score-check" />
                        0–1
                      </span>
                    </div>
                  </div>
                  <div className="score-signature">
                    <span>Firma Bianco / Casa: ____________________</span>
                    <span>Firma Nero / Ospite: ____________________</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </PageFrame>
      ))}
    </>
  )
}

function StandingsPrint({
  document
}: {
  document: PrintStandingsDocument
}): JSX.Element {
  const filtered = document.filter.kind !== 'ALL'
  const codes = document.meta.tieBreaks

  return (
    <>
      {document.pages.map((page) => (
        <PageFrame
          key={page.pageNumber}
          document={document}
          pageNumber={page.pageNumber}
          totalPages={page.totalPages}
          subtitle={
            filtered
              ? `${document.filterLabel} · ${page.rows.length} di ${document.totalParticipants} partecipanti · la classifica ufficiale non cambia`
              : `${document.totalParticipants} partecipanti · ${document.meta.engineNote}`
          }
        >
          {page.rows.length === 0 ? (
            <div className="empty-note">Nessun partecipante corrisponde al filtro selezionato.</div>
          ) : (
            <>
              <table style={{ tableLayout: 'auto' }}>
                <thead>
                  <tr>
                    <th className="right">{filtered ? 'Pos. ass.' : 'Pos.'}</th>
                    {filtered ? <th className="right">Pos. filtro</th> : null}
                    <th className="right">TPN</th>
                    <th>Partecipante</th>
                    <th className="right">Punti</th>
                    <th className="right">GP</th>
                    <th className="center">V / P / S</th>
                    {codes.map((code) => (
                      <th key={code} className="right">
                        {tieBreakHeader(code)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((row) => (
                    <tr key={row.entityId}>
                      <td className="right numeric">
                        {row.absoluteRank}
                        {row.exAequo ? '=' : ''}
                      </td>
                      {filtered ? (
                        <td className="right numeric">{row.filterPosition ?? '—'}</td>
                      ) : null}
                      <td className="right numeric">{row.tpn}</td>
                      <td className="name-cell">{row.name}</td>
                      <td className="right numeric">
                        <strong>{formatValue(row.scoreX2, 2)}</strong>
                      </td>
                      <td className="right numeric">
                        {formatValue(row.gamePointsX2, 2)}
                      </td>
                      <td className="center numeric">
                        {row.wins} / {row.draws} / {row.losses}
                      </td>
                      {codes.map((code) => {
                        const tieBreak = row.tieBreaks.find((entry) => entry.code === code)
                        return (
                          <td key={code} className="right numeric">
                            {tieBreak !== undefined && tieBreak.applicable
                              ? formatValue(tieBreak.value, tieBreak.scale)
                              : '—'}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered ? (
                <div className="table-note">
                  Le posizioni e i valori degli spareggi restano quelli della classifica
                  ufficiale calcolata sull’intero torneo; “Pos. ass.” è la posizione
                  assoluta, “Pos. filtro” la numerazione progressiva del sottoinsieme
                  filtrato.
                </div>
              ) : null}
            </>
          )}
        </PageFrame>
      ))}
    </>
  )
}

function CrosstablePrint({
  document
}: {
  document: PrintCrosstableDocument
}): JSX.Element {
  const isTeam = document.meta.mode === 'TEAM'

  return (
    <>
      {document.pages.map((page) => (
        <PageFrame
          key={page.pageNumber}
          document={document}
          pageNumber={page.pageNumber}
          totalPages={page.totalPages}
          subtitle={`Tabella ${page.columnPage}/${page.columnPages} · righe ${page.rowPage}/${page.rowPages} · ${document.participants.length} partecipanti`}
        >
          {document.participants.length === 0 ? (
            <div className="empty-note">Nessun partecipante per il tabellone incrociato.</div>
          ) : (
            <div className="crosstable-wrap">
              <table className="crosstable">
                <colgroup>
                  <col style={{ width: '58mm' }} />
                  {page.columns.map((column) => (
                    <col key={column.entityId} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th className="row-head">Partecipante</th>
                    {page.columns.map((column) => (
                      <th key={column.entityId} className="col-head">
                        <span className="rotated">
                          <span className="col-tpn numeric">{column.tpn}</span>
                          <span className="col-name">{column.name}</span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {page.rows.map((row) => (
                    <tr key={row.participant.entityId}>
                      <td className="row-label">
                        <div className="row-participant">
                          <span className="row-rank numeric">
                            {row.participant.rank ?? row.participant.position ?? '—'}
                          </span>
                          <span className="numeric subtle">{row.participant.tpn}</span>
                          <span>{row.participant.name}</span>
                        </div>
                      </td>
                      {row.cells.map((cell, columnIndex) => {
                        const column = page.columns[columnIndex]
                        const diagonal =
                          column !== undefined &&
                          column.entityId === row.participant.entityId

                        if (diagonal) {
                          return (
                            <td
                              key={column?.entityId ?? String(columnIndex)}
                              className="cell diagonal"
                            />
                          )
                        }

                        return (
                          <td
                            key={column?.entityId ?? String(columnIndex)}
                            className={`cell ${cell === null ? 'cell-empty' : ''}`}
                          >
                            {cell === null
                              ? null
                              : cell.encounters.map((encounter, encounterIndex) => {
                                  const colorLabel =
                                    encounter.color === 'W'
                                      ? 'B'
                                      : encounter.color === 'B'
                                        ? 'N'
                                        : encounter.color === 'HOME'
                                          ? 'C'
                                          : encounter.color === 'AWAY'
                                            ? 'O'
                                            : null
                                  const metaParts = [
                                    colorLabel,
                                    `T${encounter.roundNumber}`
                                  ].filter((part): part is string => part !== null)

                                  return (
                                    <div
                                      key={`${encounter.roundNumber}-${encounterIndex}`}
                                      className={`encounter ${
                                        encounter.pending ? 'pending' : ''
                                      }`}
                                    >
                                      <span className="enc-result numeric">
                                        {encounter.resultLabel}
                                      </span>
                                      {metaParts.length === 0 ? null : (
                                        <span className="enc-meta numeric">
                                          {metaParts.join('·')}
                                        </span>
                                      )}
                                      {encounter.detail === null ? null : (
                                        <span className="enc-detail numeric">
                                          {encounter.detail}
                                        </span>
                                      )}
                                    </div>
                                  )
                                })}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="crosstable-legend">
                {isTeam
                  ? 'Punti match dal punto di vista della squadra di riga; sotto, punteggio scacchiere (es. 2½–1½). C = Casa, O = Ospite, T# = turno. Un doppio girone mostra due incontri nella stessa cella. Le colonne seguono l’ordine di riga.'
                  : 'Risultati dal punto di vista del partecipante di riga. B = Bianco, N = Nero, T# = turno. Un doppio girone mostra due incontri nella stessa cella. Le colonne seguono l’ordine di riga.'}
              </div>
            </div>
          )}
        </PageFrame>
      ))}
    </>
  )
}

function renderDocument(document: PrintDocument): JSX.Element {
  switch (document.kind) {
    case 'ROSTER':
      return <RosterPrint document={document} />
    case 'PAIRINGS':
      return <PairingsPrint document={document} />
    case 'SCORESHEETS':
      return <ScoreSheetsPrint document={document} />
    case 'STANDINGS':
      return <StandingsPrint document={document} />
    case 'CROSSTABLE':
      return <CrosstablePrint document={document} />
  }
}

export function PrintApp(): JSX.Element {
  const [document, setDocument] = useState<PrintDocument | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      try {
        const response = await window.arbiterPrint.getDocument()

        if (cancelled) {
          return
        }

        if (!response.ok) {
          setError(response.error.message)
          return
        }

        setDocument(response.data)
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Errore sconosciuto')
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (document === null && error === null) {
      return
    }

    let cancelled = false
    const root = window.document.documentElement

    if (document !== null) {
      root.dataset.orientation = document.landscape ? 'landscape' : 'portrait'
      window.document.title = `${document.meta.tournamentName} · ${document.kind}`
      let style = window.document.getElementById(
        'arbiterdesk-page-orientation'
      ) as HTMLStyleElement | null

      if (style === null) {
        style = window.document.createElement('style')
        style.id = 'arbiterdesk-page-orientation'
        window.document.head.appendChild(style)
      }

      style.textContent = `@page { size: A4 ${document.landscape ? 'landscape' : 'portrait'}; margin: 10mm; }`
    }

    void (async () => {
      try {
        await window.document.fonts.ready
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve())
          })
        })
      } finally {
        if (!cancelled) {
          const overflowPages: number[] = []
          window.document.querySelectorAll<HTMLElement>('.print-page').forEach((page, index) => {
            if (page.scrollHeight > page.clientHeight + 1) {
              overflowPages.push(index + 1)
            }
          })
          await window.arbiterPrint.markReady({ overflowPages })
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [document, error])

  if (error !== null) {
    return <div className="print-error">Impossibile preparare il documento: {error}</div>
  }

  if (document === null) {
    return <div className="print-error">Preparazione documento…</div>
  }

  return <div className="print-document">{renderDocument(document)}</div>
}

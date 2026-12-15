import type { TournamentSnapshot } from '@shared/domain'
import type { HealthInfo } from '@shared/ipc'
import { formatDate, statusLabel } from '../lib/format'
import { Modal } from './ui'
import { TechnicalDetails, TechnicalRow } from './feedback'

export function TechnicalInfoModal({
  health,
  snapshot,
  onClose
}: {
  health: HealthInfo | null
  snapshot: TournamentSnapshot | null
  onClose: () => void
}): JSX.Element {
  return (
    <Modal
      title="Info tecniche"
      description="Dati diagnostici del programma. Servono solo per assistenza e controllo."
      onClose={onClose}
    >
      <div className="grid gap-4">
        <TechnicalDetails summary="Applicazione" >
          <TechnicalRow label="Versione" value={health?.appVersion ?? '—'} />
          <TechnicalRow label="Electron" value={health?.electronVersion ?? '—'} />
          <TechnicalRow label="Chromium" value={health?.chromeVersion ?? '—'} />
          <TechnicalRow label="Node" value={health?.nodeVersion ?? '—'} />
          <TechnicalRow label="Piattaforma" value={health?.platform ?? '—'} />
          <TechnicalRow label="Edizione" value={health?.packaged === true ? 'pacchetto Windows' : 'sviluppo'} />
          <TechnicalRow
            label="Database"
            value={health?.database.state === 'open' ? 'aperto' : 'chiuso'}
          />
          {health?.database.journalMode === null || health?.database.journalMode === undefined ? null : (
            <TechnicalRow label="Journal" value={health.database.journalMode} />
          )}
        </TechnicalDetails>

        {snapshot === null ? (
          <p className="text-xs text-slate-500">Nessun torneo aperto.</p>
        ) : (
          <TechnicalDetails summary="Torneo">
            <TechnicalRow label="Nome" value={snapshot.tournament.name} />
            <TechnicalRow label="Stato" value={statusLabel(snapshot.tournament.status)} />
            <TechnicalRow label="ID" value={snapshot.tournament.id} />
            <TechnicalRow label="Revisione" value={snapshot.tournament.revision} />
            <TechnicalRow label="File" value={snapshot.filePath} />
            <TechnicalRow label="Creato" value={formatDate(snapshot.tournament.createdAt)} />
            <TechnicalRow label="Aggiornato" value={formatDate(snapshot.tournament.updatedAt)} />
            <TechnicalRow label="Regole abbinamento" value={snapshot.tournament.pairingRuleset} />
            <TechnicalRow label="Regole spareggi" value={snapshot.tournament.tiebreakRuleset} />
          </TechnicalDetails>
        )}

        {health === null ? null : (
          <TechnicalDetails summary="Percorsi">
            <TechnicalRow label="Modulo nativo" value={health.nativeModulePath ?? '—'} />
            <TechnicalRow label="Motore abbinamenti" value={health.pairingWorkerPath} />
          </TechnicalDetails>
        )}
      </div>
    </Modal>
  )
}

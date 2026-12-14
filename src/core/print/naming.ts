import type { PrintDocument } from '../../shared/print'

function slug(value: string): string {
  const cleaned = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .trim()
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')

  return cleaned === '' ? 'torneo' : cleaned.slice(0, 80)
}

export function suggestedPdfFileName(document: PrintDocument): string {
  const base = slug(document.meta.tournamentName)
  const round = document.meta.roundNumber

  switch (document.kind) {
    case 'ROSTER':
      return `${base}-iscritti.pdf`
    case 'PAIRINGS':
      return `${base}-abbinamenti-turno-${round ?? 'x'}.pdf`
    case 'SCORESHEETS':
      return `${base}-segnapunti-turno-${round ?? 'x'}.pdf`
    case 'STANDINGS': {
      const suffix =
        document.filter.kind === 'ALL'
          ? ''
          : `-${slug(document.filterLabel.toLowerCase())}`
      return `${base}-classifica${suffix}.pdf`
    }
    case 'CROSSTABLE':
      return `${base}-tabellone-incrociato.pdf`
  }
}

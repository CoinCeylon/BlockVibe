import type { AuditRecordSourceType } from '../types/audit'

export function getAuditSourceBadgeVariant(
  sourceType: AuditRecordSourceType,
): 'neutral' | 'blue' | 'emerald' | 'navy' {
  switch (sourceType) {
    case 'Cardano Preprod / Demo Ledger':
      return 'emerald'
    case 'Simulated Midnight Proof':
      return 'blue'
    case 'Local Hash Check':
      return 'navy'
    case 'Application Demo Record':
    default:
      return 'neutral'
  }
}

export function formatCsvTimestamp(iso: string | null | undefined): string {
  if (!iso) return ''
  return iso.slice(0, 19).replace('T', ' ')
}

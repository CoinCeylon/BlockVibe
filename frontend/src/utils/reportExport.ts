import type { SharedAuditEventRecord } from '../types/audit'
import { formatCsvTimestamp } from './auditFormatters'

/**
 * Neutralizes spreadsheet formula injection by prefixing cells beginning with
 * '=', '+', '-', '@', tab, or carriage return with a leading apostrophe.
 */
export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(raw)
  const guarded = needsFormulaGuard ? `'${raw}` : raw
  const escaped = guarded.replaceAll('"', '""')
  return `"${escaped}"`
}

export function buildAuditEventsCsv(events: SharedAuditEventRecord[]): string {
  const headers = [
    'Event ID',
    'Tender Reference',
    'Contract Reference',
    'Delivery Reference',
    'Escrow Reference',
    'Category',
    'Event Type',
    'Responsible Actor',
    'Outcome',
    'Source Type',
    'Verification Ref',
    'Timestamp',
    'Description',
  ]

  const rows = events.map((event) =>
    [
      event.id,
      event.tenderReference,
      event.contractReference ?? '',
      event.deliveryReference ?? '',
      event.escrowReference ?? '',
      event.category,
      event.eventType,
      event.actor,
      event.outcome,
      event.sourceType,
      event.verificationReference ?? '',
      formatCsvTimestamp(event.timestamp),
      event.description,
    ]
      .map(sanitizeCsvCell)
      .join(','),
  )

  return [headers.map(sanitizeCsvCell).join(','), ...rows].join('\n')
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

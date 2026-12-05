import type { SharedAuditEventRecord } from '../../types/audit'
import { getAuditSourceBadgeVariant } from '../../utils/auditFormatters'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

interface AuditTimelineProps {
  events: SharedAuditEventRecord[]
  title?: string
  maxItems?: number
}

export function AuditTimeline({
  events,
  title = 'Chronological Audit Trail',
  maxItems = 25,
}: AuditTimelineProps) {
  const visible = events.slice(0, maxItems)

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Recorded activity events across tender, verification, delivery, and
        settlement phases.
      </p>

      <div className="mt-4 space-y-3">
        {visible.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#0F172A]">
                  {item.eventType}
                </span>
                <Badge variant={getAuditSourceBadgeVariant(item.sourceType)}>
                  {item.sourceType}
                </Badge>
              </div>
              <span className="text-[11px] text-[#64748B]">
                {formatDateTime(item.timestamp)}
              </span>
            </div>
            <p className="mt-1 text-[#0F172A]">{item.description}</p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Tender: {item.tenderReference} • Actor: {item.actor}
              {item.verificationReference
                ? ` • Ref: ${item.verificationReference}`
                : ''}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}

import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import type { SharedAuditEventRecord } from '../../types/audit'
import { getAuditSourceBadgeVariant } from '../../utils/auditFormatters'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { EmptyState } from '../ui/EmptyState'

interface AuditEventTableProps {
  events: SharedAuditEventRecord[]
  title?: string
}

export function AuditEventTable({
  events,
  title = 'Shared Procurement Audit Log',
}: AuditEventTableProps) {
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null)
  const selected = events.find((e) => e.id === selectedEventId) ?? null

  return (
    <div className="space-y-4">
      <Card padding="md" className="border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">{title}</h3>
            <p className="text-xs text-[#64748B]">
              Shared procurement lifecycle events labelled by verification
              source. Application-level demo logs are not immutable ledger
              proofs.
            </p>
          </div>
          <Badge variant="neutral">{events.length} events</Badge>
        </div>

        {events.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="No matching audit events"
            description="Audit events from tender publishing, evaluation, verification, delivery, and escrow actions will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2.5 pr-3 font-semibold">Event Type</th>
                  <th className="py-2.5 pr-3 font-semibold">Tender / Contract</th>
                  <th className="py-2.5 pr-3 font-semibold">Responsible User</th>
                  <th className="py-2.5 pr-3 font-semibold">Outcome</th>
                  <th className="py-2.5 pr-3 font-semibold">Source Type</th>
                  <th className="py-2.5 pr-3 font-semibold">Timestamp</th>
                  <th className="py-2.5 text-right font-semibold">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {events.map((evt) => (
                  <tr key={evt.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#0F172A]">
                        {evt.eventType}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {evt.category}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-mono font-medium text-[#0F172A]">
                        {evt.tenderReference}
                      </p>
                      {evt.contractReference ? (
                        <p className="text-[11px] text-[#64748B]">
                          {evt.contractReference}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2.5 pr-3 text-[#0F172A]">{evt.actor}</td>
                    <td className="py-2.5 pr-3 font-medium text-[#0F172A]">
                      {evt.outcome}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={getAuditSourceBadgeVariant(evt.sourceType)}>
                        {evt.sourceType}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-3 text-[#64748B]">
                      {formatDateTime(evt.timestamp)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEventId((prev) =>
                            prev === evt.id ? null : evt.id,
                          )
                        }
                        className="font-medium text-[#2563EB] hover:underline"
                      >
                        {selectedEventId === evt.id ? 'Hide' : 'Inspect'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selected ? (
        <Card padding="md" className="border-[#E2E8F0] bg-[#F8FAFC]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              {selected.eventType} — {selected.tenderReference}
            </h4>
            <Badge variant={getAuditSourceBadgeVariant(selected.sourceType)}>
              {selected.sourceType}
            </Badge>
          </div>
          <p className="mt-2 text-xs text-[#0F172A]">{selected.description}</p>
          <p className="mt-1 text-[11px] text-[#64748B]">
            Actor: {selected.actor} • Reference:{' '}
            {selected.verificationReference ?? 'N/A'} • Recorded:{' '}
            {formatDateTime(selected.timestamp)}
          </p>
        </Card>
      ) : null}
    </div>
  )
}

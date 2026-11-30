import { Activity } from 'lucide-react'
import type { EvaluationAuditEvent } from '../../../types/evaluation'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface EvaluationAuditTimelineProps {
  events: EvaluationAuditEvent[]
}

export function EvaluationAuditTimeline({
  events,
}: EvaluationAuditTimelineProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Evaluation Audit Trail (Demo Application Log)</CardTitle>
        <CardDescription>
          Application-level demonstration events—not immutable Midnight or
          Cardano blockchain records
        </CardDescription>
      </CardHeader>

      {events.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No evaluation audit events recorded yet"
          description="Run an evaluation audit check or confirm an award to record application-level audit events."
        />
      ) : (
        <ol className="space-y-3">
          {events.map((ev) => (
            <li
              key={ev.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="blue" size="sm">
                    {ev.eventType}
                  </Badge>
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {ev.reference}
                  </span>
                </div>
                <span className="text-[11px] text-[#64748B]">
                  {formatDateTime(ev.timestamp)}
                </span>
              </div>
              <p className="mt-1.5 text-[#0F172A]">{ev.description}</p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Actor: {ev.actor} · Outcome: <strong>{ev.outcome}</strong>
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

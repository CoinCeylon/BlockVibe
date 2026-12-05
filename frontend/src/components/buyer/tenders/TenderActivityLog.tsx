import { Activity } from 'lucide-react'
import type { ProcurementActivityItem } from '../../../types/procurement'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface TenderActivityLogProps {
  activities: ProcurementActivityItem[]
}

export function TenderActivityLog({ activities }: TenderActivityLogProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Tender Activity History</CardTitle>
        <CardDescription>
          Chronological demonstration log for this tender
        </CardDescription>
      </CardHeader>

      {activities.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No activity recorded yet"
          description="Actions taken on this tender will appear here."
        />
      ) : (
        <ol className="space-y-3">
          {activities.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#0F172A]">
                  {item.title}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {formatDateTime(item.timestamp)}
                </span>
              </div>
              <p className="mt-1 text-[#64748B]">{item.description}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                Actor: {item.actorLabel}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

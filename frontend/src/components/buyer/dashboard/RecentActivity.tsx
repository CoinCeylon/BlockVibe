import {
  Activity,
  Clock,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  Vault,
  XCircle,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerTenderDetailsRoute } from '../../../constants/routes'
import type {
  ProcurementActivityItem,
  ProcurementActivityType,
} from '../../../types/procurement'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface RecentActivityProps {
  activities: ProcurementActivityItem[]
}

const ACTIVITY_ICONS: Record<ProcurementActivityType, typeof FilePlus2> = {
  tender_created: FilePlus2,
  tender_published: FileCheck2,
  quotation_received: FileSpreadsheet,
  deadline_reached: Clock,
  evaluation_started: Activity,
  tender_awarded: FileCheck2,
  tender_cancelled: XCircle,
  delivery_completed: FileCheck2,
  escrow_updated: Vault,
}

export function RecentActivity({ activities }: RecentActivityProps) {
  const latest = activities.slice(0, 6)

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Recent Activity</CardTitle>
        <CardDescription>
          Illustrative procurement timeline events
        </CardDescription>
      </CardHeader>

      {latest.length === 0 ? (
        <EmptyState
          icon={Activity}
          title="No recorded activity"
          description="Tender creation, publishing and quotation events will appear here."
        />
      ) : (
        <ul className="space-y-3.5">
          {latest.map((item) => {
            const Icon = ACTIVITY_ICONS[item.type]
            return (
              <li
                key={item.id}
                className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
              >
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#059669] shadow-2xs">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      {item.title}
                    </p>
                    <Link
                      to={getBuyerTenderDetailsRoute(item.tenderId)}
                      className="font-mono text-[11px] font-semibold text-[#2563EB] hover:underline"
                    >
                      {item.tenderReference}
                    </Link>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
                    {item.description}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {formatDateTime(item.timestamp)} · {item.actorLabel}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

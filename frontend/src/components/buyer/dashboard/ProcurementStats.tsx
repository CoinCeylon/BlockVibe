import {
  CheckCircle2,
  Clock,
  FileEdit,
  FileSpreadsheet,
  FolderKanban,
  Scale,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { BuyerDashboardMetrics } from '../../../utils/tenderFormatters'
import { Card } from '../../ui'

export interface ProcurementStatsProps {
  metrics: BuyerDashboardMetrics
  quotationsUnavailable?: boolean
}

interface StatItem {
  label: string
  value: number | string
  helper: string
  icon: LucideIcon
  toneClass: string
}

export function ProcurementStats({
  metrics,
  quotationsUnavailable = false,
}: ProcurementStatsProps) {
  const items: StatItem[] = [
    {
      label: 'Total Tenders',
      value: metrics.totalTenders,
      helper: 'Loaded organization tenders',
      icon: FolderKanban,
      toneClass: 'bg-[#0F172A] text-[#10B981]',
    },
    {
      label: 'Active Tenders',
      value: metrics.activeTenders,
      helper: 'Open, closed & evaluating',
      icon: Clock,
      toneClass: 'bg-emerald-50 text-[#059669] border border-emerald-200',
    },
    {
      label: 'Draft Tenders',
      value: metrics.draftTenders,
      helper: 'Editable before publish',
      icon: FileEdit,
      toneClass: 'bg-slate-100 text-[#0F172A] border border-slate-200',
    },
    {
      label: 'Quotations Received',
      value: quotationsUnavailable ? '—' : metrics.totalQuotationsReceived,
      helper: quotationsUnavailable
        ? 'Pending Quotations API'
        : 'Active supplier submissions',
      icon: FileSpreadsheet,
      toneClass: 'bg-blue-50 text-[#2563EB] border border-blue-200',
    },
    {
      label: 'Pending Evaluations',
      value: quotationsUnavailable ? '—' : metrics.pendingEvaluations,
      helper: quotationsUnavailable
        ? 'Pending Evaluation API'
        : 'Awaiting evaluation phase',
      icon: Scale,
      toneClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    },
    {
      label: 'Completed Tenders',
      value: metrics.completedTenders,
      helper: 'Delivered & closed',
      icon: CheckCircle2,
      toneClass: 'bg-emerald-50 text-[#10B981] border border-emerald-200',
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <Card key={item.label} variant="default" padding="sm">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium text-[#64748B]">{item.label}</p>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.toneClass}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold tracking-tight text-[#0F172A]">
              {item.value}
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">{item.helper}</p>
          </Card>
        )
      })}
    </div>
  )
}

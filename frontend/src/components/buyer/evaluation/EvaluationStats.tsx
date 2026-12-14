import { CheckCircle2, Clock, FileSpreadsheet, XCircle } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SupplierEvaluationRow } from '../../../types/evaluation'
import { Card } from '../../ui'

export interface EvaluationStatsProps {
  totalSubmissions: number
  acceptedCount?: number
  rows: SupplierEvaluationRow[]
}

interface StatCard {
  label: string
  value: number
  icon: LucideIcon
  toneClass: string
}

export function EvaluationStats({
  totalSubmissions,
  acceptedCount,
  rows,
}: EvaluationStatsProps) {
  const awaitingReview = rows.filter(
    (r) => r.finalStatus === 'Pending Review',
  ).length
  const qualified = rows.filter((r) => r.finalStatus === 'Qualified').length
  const disqualified = rows.filter(
    (r) => r.finalStatus === 'Disqualified',
  ).length

  const cards: StatCard[] = [
    {
      label: 'Accepted Bids',
      value: acceptedCount ?? totalSubmissions,
      icon: FileSpreadsheet,
      toneClass: 'bg-[#0F172A] text-[#10B981]',
    },
    {
      label: 'Eligible Bids',
      value: qualified,
      icon: CheckCircle2,
      toneClass: 'bg-emerald-50 text-[#059669] border border-emerald-200',
    },
    {
      label: 'Disqualified Bids',
      value: disqualified,
      icon: XCircle,
      toneClass: 'bg-red-50 text-red-700 border border-red-200',
    },
    {
      label: 'Pending Review',
      value: awaitingReview,
      icon: Clock,
      toneClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((item) => {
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
            <p className="mt-2.5 text-2xl font-bold text-[#0F172A]">
              {item.value}
            </p>
          </Card>
        )
      })}
    </div>
  )
}

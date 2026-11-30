import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Card } from '../ui'

export interface VerificationStatsProps {
  totalQuotations: number
  pendingCount: number
  verifiedCount: number
  failedCount: number
  manualReviewCount: number
}

interface StatConfig {
  label: string
  value: number
  helper: string
  icon: LucideIcon
  toneClass: string
}

export function VerificationStats({
  totalQuotations,
  pendingCount,
  verifiedCount,
  failedCount,
  manualReviewCount,
}: VerificationStatsProps) {
  const items: StatConfig[] = [
    {
      label: 'Submitted Quotations',
      value: totalQuotations,
      helper: 'Active submissions tracked',
      icon: FileSpreadsheet,
      toneClass: 'bg-[#0F172A] text-[#10B981]',
    },
    {
      label: 'Requests Pending',
      value: pendingCount,
      helper: 'Not requested or pending',
      icon: Clock,
      toneClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    },
    {
      label: 'Verified (Demo/ZK)',
      value: verifiedCount,
      helper: 'Satisfied requirements',
      icon: CheckCircle2,
      toneClass: 'bg-emerald-50 text-[#059669] border border-emerald-200',
    },
    {
      label: 'Failed / Unavailable',
      value: failedCount,
      helper: 'Failed or service errors',
      icon: XCircle,
      toneClass: 'bg-red-50 text-red-700 border border-red-200',
    },
    {
      label: 'Manual Review Needed',
      value: manualReviewCount,
      helper: 'Credential or self-declared',
      icon: AlertTriangle,
      toneClass: 'bg-blue-50 text-[#2563EB] border border-blue-200',
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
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

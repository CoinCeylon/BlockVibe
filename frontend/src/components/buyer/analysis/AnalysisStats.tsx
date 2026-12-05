import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSearch,
  FileSpreadsheet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { DocumentAnalysisRecord } from '../../../types/analysis'
import { countFlaggedInconsistencies } from '../../../utils/requirementMatcher'
import { Card } from '../../ui'

export interface AnalysisStatsProps {
  records: DocumentAnalysisRecord[]
}

interface StatItem {
  label: string
  value: number
  helper: string
  icon: LucideIcon
  toneClass: string
}

export function AnalysisStats({ records }: AnalysisStatsProps) {
  const totalDocuments = records.length
  const awaitingAnalysis = records.filter(
    (r) => r.status === 'Not Analyzed' || r.status === 'Queued',
  ).length
  const underReview = records.filter(
    (r) => r.status === 'Processing' || r.status === 'Review Required',
  ).length
  const completedReviews = records.filter(
    (r) => r.status === 'Review Completed',
  ).length
  const requiringAttention = records.filter(
    (r) => r.status === 'Failed' || countFlaggedInconsistencies(r) > 0,
  ).length

  const items: StatItem[] = [
    {
      label: 'Total Documents',
      value: totalDocuments,
      helper: 'Quotation packages tracked',
      icon: FileSpreadsheet,
      toneClass: 'bg-[#0F172A] text-[#10B981]',
    },
    {
      label: 'Awaiting Analysis',
      value: awaitingAnalysis,
      helper: 'Not analyzed or queued',
      icon: Clock,
      toneClass: 'bg-slate-100 text-[#0F172A] border border-slate-200',
    },
    {
      label: 'Under Review',
      value: underReview,
      helper: 'Processing or awaiting sign-off',
      icon: FileSearch,
      toneClass: 'bg-blue-50 text-[#2563EB] border border-blue-200',
    },
    {
      label: 'Completed Reviews',
      value: completedReviews,
      helper: 'Human review finalized',
      icon: CheckCircle2,
      toneClass: 'bg-emerald-50 text-[#059669] border border-emerald-200',
    },
    {
      label: 'Needs Attention',
      value: requiringAttention,
      helper: 'Open findings or failed runs',
      icon: AlertTriangle,
      toneClass: 'bg-amber-50 text-amber-700 border border-amber-200',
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

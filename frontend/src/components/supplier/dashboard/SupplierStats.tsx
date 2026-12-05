import {
  Award,
  FileEdit,
  FileSpreadsheet,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SupplierDashboardMetrics } from '../../../utils/quotationCalculations'
import { Card } from '../../ui'

export interface SupplierStatsProps {
  metrics: SupplierDashboardMetrics
  quotationsUnavailable?: boolean
  downstreamModulesUnavailable?: boolean
}

interface StatCardConfig {
  label: string
  value: number | string
  helper: string
  icon: LucideIcon
  toneClass: string
}

export function SupplierStats({
  metrics,
  quotationsUnavailable = false,
  downstreamModulesUnavailable = false,
}: SupplierStatsProps) {
  const cards: StatCardConfig[] = [
    {
      label: 'Available Tenders',
      value: metrics.availableTenders,
      helper: 'Published & open',
      icon: Search,
      toneClass: 'bg-[#0F172A] text-[#10B981]',
    },
    {
      label: 'Submitted Quotations',
      value: quotationsUnavailable ? '—' : metrics.submittedQuotations,
      helper: quotationsUnavailable
        ? 'Quotation API unavailable'
        : downstreamModulesUnavailable
          ? 'Non-draft API records'
          : 'Active submissions',
      icon: FileSpreadsheet,
      toneClass: 'bg-blue-50 text-[#2563EB] border border-blue-200',
    },
    {
      label: 'Draft Quotations',
      value: quotationsUnavailable ? '—' : metrics.draftQuotations,
      helper: quotationsUnavailable
        ? 'Quotation API unavailable'
        : downstreamModulesUnavailable
          ? 'Saved in Quotation API'
          : 'Saved in progress',
      icon: FileEdit,
      toneClass: 'bg-slate-100 text-[#0F172A] border border-slate-200',
    },
    {
      label: 'Awarded Contracts',
      value: downstreamModulesUnavailable ? '—' : metrics.awardedContracts,
      helper: downstreamModulesUnavailable
        ? 'Pending Evaluation API'
        : 'Selected tenders',
      icon: Award,
      toneClass: 'bg-emerald-50 text-[#059669] border border-emerald-200',
    },
    {
      label: 'Pending Verification',
      value: downstreamModulesUnavailable ? '—' : metrics.pendingVerification,
      helper: downstreamModulesUnavailable
        ? 'Pending Midnight API'
        : 'Awaiting Midnight ZK',
      icon: ShieldCheck,
      toneClass: 'bg-amber-50 text-amber-700 border border-amber-200',
    },
    {
      label: 'Pending Payments',
      value: downstreamModulesUnavailable ? '—' : metrics.pendingPayments,
      helper: downstreamModulesUnavailable
        ? 'Pending Escrow API'
        : 'Escrow settlement queue',
      icon: Wallet,
      toneClass: 'bg-emerald-50 text-[#10B981] border border-emerald-200',
    },
  ]

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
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

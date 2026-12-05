import {
  AlertTriangle,
  Award,
  CheckCircle2,
  FileSearch,
  Landmark,
  PackageCheck,
  Scale,
} from 'lucide-react'
import type { AuditorProcurementRecordSummary } from '../../../types/audit'
import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import { Card } from '../../ui/Card'

interface AuditorStatsProps {
  summaries: AuditorProcurementRecordSummary[]
}

export function AuditorStats({ summaries }: AuditorStatsProps) {
  const { isIntegrationMode } = useIntegrationMode()
  const total = summaries.length
  const completedEvaluations = summaries.filter(
    (s) => s.evaluationStatus === 'Completed',
  ).length
  const awardedContracts = summaries.filter(
    (s) => s.awardStatus === 'Awarded' || s.awardStatus === 'Completed',
  ).length
  const deliveriesAccepted = summaries.filter(
    (s) => s.deliveryStatus === 'Accepted' || s.deliveryStatus === 'Completed',
  ).length
  const activeEscrows = summaries.filter((s) =>
    [
      'Awaiting Funding',
      'Funding Pending',
      'Funded',
      'Awaiting Delivery',
      'Delivery Confirmed',
      'Release Pending',
    ].includes(s.settlementStatus),
  ).length
  const completedSettlements = summaries.filter(
    (s) => s.settlementStatus === 'Released',
  ).length
  const flaggedRecords = summaries.filter((s) => s.hasFlaggedIssue).length

  const metrics: Array<{ label: string; value: number | string; icon: typeof FileSearch }> = [
    { label: 'Authorized Records', value: total, icon: FileSearch },
    {
      label: 'Completed Evaluations',
      value: isIntegrationMode ? '—' : completedEvaluations,
      icon: Scale,
    },
    {
      label: 'Awarded Contracts',
      value: isIntegrationMode ? '—' : awardedContracts,
      icon: Award,
    },
    {
      label: 'Deliveries Accepted',
      value: isIntegrationMode ? '—' : deliveriesAccepted,
      icon: PackageCheck,
    },
    {
      label: 'Active Escrows',
      value: isIntegrationMode ? '—' : activeEscrows,
      icon: Landmark,
    },
    {
      label: 'Completed Settlements',
      value: isIntegrationMode ? '—' : completedSettlements,
      icon: CheckCircle2,
    },
    {
      label: 'Flagged Records',
      value: isIntegrationMode ? '—' : flaggedRecords,
      icon: AlertTriangle,
    },
  ]

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
      {metrics.map((m) => {
        const Icon = m.icon
        const isAlert =
          m.label === 'Flagged Records' && typeof m.value === 'number' && m.value > 0
        return (
          <Card key={m.label} padding="sm" className="border-[#E2E8F0] bg-white">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium text-[#64748B]">
                  {m.label}
                </p>
                <p
                  className={`mt-1 text-xl font-bold ${
                    isAlert ? 'text-red-600' : 'text-[#0F172A]'
                  }`}
                >
                  {m.value}
                </p>
              </div>
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isAlert ? 'text-red-600' : 'text-[#059669]'
                }`}
                aria-hidden="true"
              />
            </div>
          </Card>
        )
      })}
    </div>
  )
}

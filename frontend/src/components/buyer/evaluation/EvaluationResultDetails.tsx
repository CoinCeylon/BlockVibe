import { CheckCircle2, Clock, XCircle } from 'lucide-react'
import type {
  ComplianceCheckOutcome,
  SupplierEvaluationRow,
} from '../../../types/evaluation'
import { Badge } from '../../ui'

export interface EvaluationResultDetailsProps {
  row: SupplierEvaluationRow
}

function OutcomeBadge({ outcome }: { outcome: ComplianceCheckOutcome }) {
  if (outcome === 'Passed') {
    return (
      <Badge
        variant="emerald"
        size="sm"
        icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
      >
        Passed
      </Badge>
    )
  }
  if (outcome === 'Failed') {
    return (
      <Badge
        variant="red"
        size="sm"
        icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
      >
        Failed
      </Badge>
    )
  }
  return (
    <Badge
      variant="amber"
      size="sm"
      icon={<Clock className="h-3 w-3" aria-hidden="true" />}
    >
      {outcome}
    </Badge>
  )
}

export function EvaluationResultDetails({ row }: EvaluationResultDetailsProps) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
      <p className="mb-3 text-xs font-semibold text-[#0F172A]">
        Criterion-by-Criterion Evaluation Breakdown ({row.supplierName} ·{' '}
        {row.quotationReference})
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {row.detailsBreakdown.map((detail) => (
          <div
            key={detail.criterion}
            className="rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="font-semibold text-[#0F172A]">
                {detail.criterion}
              </span>
              <OutcomeBadge outcome={detail.outcome} />
            </div>
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              Required: <strong className="text-[#0F172A]">{detail.required}</strong>
            </p>
            <p className="text-[11px] text-[#64748B]">
              Offered: <strong className="text-[#0F172A]">{detail.offered}</strong>
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">{detail.note}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

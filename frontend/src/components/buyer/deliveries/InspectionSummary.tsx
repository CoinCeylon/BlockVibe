import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react'
import type { DeliveryRecord } from '../../../types/delivery'
import type { DeliveryInspectionRecord } from '../../../types/inspection'
import { evaluateInspectionCompletion } from '../../../utils/inspectionValidator'
import { Badge } from '../../ui/Badge'
import { Card } from '../../ui/Card'

interface InspectionSummaryProps {
  delivery: DeliveryRecord
  inspection: DeliveryInspectionRecord | null
}

export function InspectionSummary({
  delivery,
  inspection,
}: InspectionSummaryProps) {
  const validation = evaluateInspectionCompletion(delivery, inspection)
  const checks = inspection?.checks ?? []
  const passedCount = checks.filter((c) => c.status === 'Passed').length
  const failedCount = checks.filter(
    (c) => c.status === 'Failed' || c.status === 'Manual Review Required',
  ).length

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-[#0F172A]">
            Inspection Decision Readiness
          </h3>
        </div>
        <Badge variant={validation.canAccept ? 'emerald' : 'amber'}>
          {validation.canAccept ? 'Ready for Acceptance' : 'Action / Checks Required'}
        </Badge>
      </div>

      <p className="mt-1 text-xs text-[#64748B]">
        Physical delivery acceptance requires authorized human review—AI and
        blockchain checks cannot certify physical product arrival.
      </p>

      <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Passed Checks</p>
          <p className="mt-1 text-lg font-bold text-[#059669]">{passedCount}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Failed / Review</p>
          <p className="mt-1 text-lg font-bold text-red-600">{failedCount}</p>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="text-[#64748B]">Mandatory Complete</p>
          <p className="mt-1 text-lg font-bold text-[#0F172A]">
            {validation.allMandatoryInspected ? 'Yes' : 'No'}
          </p>
        </div>
      </div>

      {validation.blockingIssues.length > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Blocking Findings (Acceptance Disabled)
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
            {validation.blockingIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      ) : validation.allMandatoryInspected && validation.allMandatoryPassed ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[#059669]"
            aria-hidden="true"
          />
          <span>
            All mandatory inspection checks passed with zero blocking findings.
          </span>
        </div>
      ) : null}
    </Card>
  )
}

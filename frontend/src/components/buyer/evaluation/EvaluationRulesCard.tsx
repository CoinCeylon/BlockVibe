import { Lock, Scale } from 'lucide-react'
import type { Tender } from '../../../types/tender'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Card, CardHeader, CardTitle } from '../../ui'

export interface EvaluationRulesCardProps {
  tender: Tender
  ruleCommitmentLabel: string
}

export function EvaluationRulesCard({
  tender,
  ruleCommitmentLabel,
}: EvaluationRulesCardProps) {
  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <CardHeader className="mb-0">
          <div className="flex items-center gap-2">
            <Scale className="h-4.5 w-4.5 text-[#10B981]" aria-hidden="true" />
            <CardTitle>Published Evaluation Rules (Read-Only)</CardTitle>
          </div>
        </CardHeader>
        <Badge
          variant="navy"
          size="sm"
          icon={<Lock className="h-3 w-3" aria-hidden="true" />}
        >
          Locked in Demo Workflow
        </Badge>
      </div>

      <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Evaluation Method</dt>
          <dd className="mt-1 font-bold text-[#059669]">
            {tender.evaluationCriteria.primaryMethod}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Requested Quantity</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {tender.items[0]?.quantity ?? 0} {tender.items[0]?.unit ?? 'Units'}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Maximum Budget</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {formatLkr(tender.maxBudget)}
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Minimum Warranty</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {tender.eligibilityRequirements.minimumWarrantyYears} years
          </dd>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <dt className="text-[#64748B]">Max Delivery Duration</dt>
          <dd className="mt-1 font-semibold text-[#0F172A]">
            {tender.eligibilityRequirements.maxDeliveryDays} days
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-[11px] text-[#64748B]">
        {ruleCommitmentLabel} · Required certifications:{' '}
        {tender.eligibilityRequirements.requiredCertifications.join(', ') ||
          'Standard Business Registration'}
      </p>
    </Card>
  )
}

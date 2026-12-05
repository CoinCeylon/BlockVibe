import { Lock, Scale } from 'lucide-react'
import type { TenderEvaluationCriteria } from '../../../types/tender'
import { Badge, Card } from '../../ui'

export interface EvaluationCriteriaFormProps {
  criteria: TenderEvaluationCriteria
  onChange: (next: TenderEvaluationCriteria) => void
}

export function EvaluationCriteriaForm({
  criteria,
  onChange,
}: EvaluationCriteriaFormProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 5: Evaluation Criteria
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Confirm how qualified supplier quotations will be ranked once the
          submission window closes.
        </p>
      </div>

      {/* Primary MVP Selection Method */}
      <Card variant="muted" padding="md">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-[#10B981]">
              <Scale className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Primary Method: {criteria.primaryMethod}
              </h3>
              <p className="text-xs text-[#64748B]">
                Active MVP deterministic selection rule
              </p>
            </div>
          </div>
          <Badge variant="emerald" size="sm">
            MVP Active
          </Badge>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
          Suppliers must first satisfy all mandatory eligibility rules and
          technical specifications before being ranked from lowest to highest
          qualified total quotation price.
        </p>

        <div className="mt-4 space-y-2.5 border-t border-[#E2E8F0] pt-4">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#0F172A]">
            <input
              type="checkbox"
              checked={criteria.requireMandatoryEligibility}
              onChange={(e) =>
                onChange({
                  ...criteria,
                  requireMandatoryEligibility: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
            />
            <span>Enforce mandatory supplier eligibility gate prior to price ranking</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#0F172A]">
            <input
              type="checkbox"
              checked={criteria.requireTechnicalCompliance}
              onChange={(e) =>
                onChange({
                  ...criteria,
                  requireTechnicalCompliance: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
            />
            <span>Require full technical specification compliance before ranking</span>
          </label>
        </div>
      </Card>

      {/* Future Weighted Scoring Preview (non-active) */}
      <Card variant="default" padding="md" className="border-dashed">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Weighted Multi-Criteria Scoring Preview
          </h3>
          <Badge variant="amber" size="sm">
            Future Feature (Inactive)
          </Badge>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          Shown for roadmap reference only. Weighted scoring does not alter the
          active Lowest Qualified Price evaluation logic in the MVP.
        </p>

        <div className="mt-3 grid grid-cols-3 gap-3 text-center text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <p className="text-[#64748B]">Technical</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {criteria.futureWeightedScoringPreview.technicalWeight}%
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <p className="text-[#64748B]">Price</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {criteria.futureWeightedScoringPreview.priceWeight}%
            </p>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
            <p className="text-[#64748B]">Delivery</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {criteria.futureWeightedScoringPreview.deliveryWeight}%
            </p>
          </div>
        </div>
      </Card>

      {/* Required demo lock notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            Published evaluation rules cannot be edited within the demo workflow.
          </p>
          <p className="mt-0.5 leading-relaxed">
            Note: This restriction reflects frontend demonstration workflow
            behaviour; cryptographic immutability will be enforced by backend
            and blockchain layers in later phases.
          </p>
        </div>
      </div>
    </div>
  )
}

import type { ProcurementPreferencesState } from '../../types/settings'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'

interface ProcurementPreferencesProps {
  values: ProcurementPreferencesState
  onChange: (next: ProcurementPreferencesState) => void
}

export function ProcurementPreferences({
  values,
  onChange,
}: ProcurementPreferencesProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Tender Creation Defaults
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Default evaluation baselines pre-filled when launching new LKR tenders.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Default Evaluation Method"
          value={values.defaultEvaluationMethod}
          disabled
        />
        <Input label="Currency" value={values.defaultCurrency} disabled />
        <Input
          label="Minimum Warranty (Years)"
          type="number"
          min={0}
          value={String(values.defaultMinWarrantyYears)}
          onChange={(e) =>
            onChange({
              ...values,
              defaultMinWarrantyYears: Math.max(0, Number(e.target.value) || 0),
            })
          }
        />
        <Input
          label="Max Delivery Duration (Days)"
          type="number"
          min={1}
          value={String(values.defaultMaxDeliveryDays)}
          onChange={(e) =>
            onChange({
              ...values,
              defaultMaxDeliveryDays: Math.max(1, Number(e.target.value) || 1),
            })
          }
        />
        <label className="flex items-center gap-2.5 text-xs text-[#0F172A]">
          <input
            type="checkbox"
            checked={values.requireMidnightVerification}
            onChange={(e) =>
              onChange({
                ...values,
                requireMidnightVerification: e.target.checked,
              })
            }
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span>Require Midnight eligibility verification before award</span>
        </label>
        <label className="flex items-center gap-2.5 text-xs text-[#0F172A]">
          <input
            type="checkbox"
            checked={values.requireHumanAiReview}
            onChange={(e) =>
              onChange({
                ...values,
                requireHumanAiReview: e.target.checked,
              })
            }
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span>Require human review completion for AI extraction records</span>
        </label>
      </div>
    </Card>
  )
}

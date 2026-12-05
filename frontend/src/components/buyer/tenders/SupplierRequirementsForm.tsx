import { ShieldCheck } from 'lucide-react'
import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import type { FieldErrors } from '../../../types/auth'
import type { SupplierEligibilityRequirements } from '../../../types/tender'
import type { EligibilityErrorField } from '../../../utils/tenderValidation'
import { Input, Textarea } from '../../ui'

export interface SupplierRequirementsFormProps {
  requirements: SupplierEligibilityRequirements
  errors: FieldErrors<EligibilityErrorField>
  onChange: (next: SupplierEligibilityRequirements) => void
}

export function SupplierRequirementsForm({
  requirements,
  errors,
  onChange,
}: SupplierRequirementsFormProps) {
  const { isIntegrationMode } = useIntegrationMode()
  const handleLinesChange = (
    field: 'requiredCertifications' | 'supportingDocuments',
    raw: string,
  ) => {
    const list = raw
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    onChange({ ...requirements, [field]: list })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 4: Supplier Eligibility Requirements
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Configure mandatory compliance and fulfillment thresholds suppliers
          must satisfy.
        </p>
      </div>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-[#059669]">
        <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
          <ShieldCheck className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          <span>Midnight Privacy-Preserving Verification Roadmap</span>
        </div>
        <p className="mt-1.5 text-[#059669]">
          These eligibility rules will later be verified through Midnight
          zero-knowledge proofs so suppliers can prove compliance without
          exposing private financial or registration documents. No ZK proofs are
          generated in this Phase 4 frontend demo.
        </p>
      </div>

      <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm font-medium text-[#0F172A]">
        <input
          type="checkbox"
          checked={requirements.verifiedBusinessRegistration}
          onChange={(e) =>
            onChange({
              ...requirements,
              verifiedBusinessRegistration: e.target.checked,
            })
          }
          className="h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
        />
        <span>Require verified business registration</span>
      </label>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Min. Years of Experience"
          type="number"
          min={0}
          value={String(requirements.minimumYearsExperience)}
          onChange={(e) =>
            onChange({
              ...requirements,
              minimumYearsExperience: Math.max(0, Number(e.target.value) || 0),
            })
          }
          error={errors.minimumYearsExperience}
        />

        <Input
          label="Min. Warranty (Years)"
          type="number"
          min={0}
          helperText={
            isIntegrationMode
              ? `Converted to ${Math.round(requirements.minimumWarrantyYears * 12)} months for API items.`
              : undefined
          }
          value={String(requirements.minimumWarrantyYears)}
          onChange={(e) =>
            onChange({
              ...requirements,
              minimumWarrantyYears: Math.max(0, Number(e.target.value) || 0),
            })
          }
          error={errors.minimumWarrantyYears}
        />

        <Input
          label="Max. Delivery Duration (Days)"
          type="number"
          min={isIntegrationMode ? 0 : 1}
          max={isIntegrationMode ? 3650 : undefined}
          helperText={
            isIntegrationMode
              ? '1-3650 days, or 0 to clear/omit max_delivery_days.'
              : undefined
          }
          value={String(requirements.maxDeliveryDays)}
          onChange={(e) =>
            onChange({
              ...requirements,
              maxDeliveryDays: Math.max(
                isIntegrationMode ? 0 : 1,
                Number(e.target.value) || (isIntegrationMode ? 0 : 1),
              ),
            })
          }
          error={errors.maxDeliveryDays}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Textarea
          label="Required Certifications (one per line)"
          rows={3}
          placeholder="Authorized Hardware Reseller Letter&#10;ISO 9001 Quality Management"
          value={requirements.requiredCertifications.join('\n')}
          onChange={(e) =>
            handleLinesChange('requiredCertifications', e.target.value)
          }
        />

        <Textarea
          label="Supporting Documents (one per line)"
          rows={3}
          placeholder="Technical Specification Compliance Sheet&#10;Warranty Undertaking"
          value={requirements.supportingDocuments.join('\n')}
          onChange={(e) =>
            handleLinesChange('supportingDocuments', e.target.value)
          }
        />
      </div>

      <Input
        label="Optional Minimum Financial Eligibility Requirement"
        placeholder="e.g. Minimum annual turnover of LKR 5,000,000"
        value={requirements.financialEligibilityNote}
        onChange={(e) =>
          onChange({
            ...requirements,
            financialEligibilityNote: e.target.value,
          })
        }
      />
    </div>
  )
}

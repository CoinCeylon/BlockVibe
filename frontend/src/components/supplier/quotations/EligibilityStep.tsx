import { ShieldAlert } from 'lucide-react'
import type { FieldErrors } from '../../../types/auth'
import type {
  EligibilityDeclarationStatus,
  SupplierEligibilityDeclaration,
} from '../../../types/quotation'
import type { SupplierEligibilityRequirements } from '../../../types/tender'
import type { EligibilityDeclarationErrorField } from '../../../utils/quotationValidation'
import { Badge, Card, Input, Select, Textarea } from '../../ui'

export interface EligibilityStepProps {
  declarations: SupplierEligibilityDeclaration
  buyerRequirements: SupplierEligibilityRequirements
  errors: FieldErrors<EligibilityDeclarationErrorField>
  onChange: (next: SupplierEligibilityDeclaration) => void
}

const DECLARATION_STATUS_OPTIONS: Array<{
  value: EligibilityDeclarationStatus
  label: string
}> = [
  { value: 'Information provided', label: 'Information provided' },
  { value: 'Pending document review', label: 'Pending document review' },
  { value: 'Verification required', label: 'Verification required' },
]

export function EligibilityStep({
  declarations,
  buyerRequirements,
  errors,
  onChange,
}: EligibilityStepProps) {
  const update = <K extends keyof SupplierEligibilityDeclaration>(
    field: K,
    value: SupplierEligibilityDeclaration[K],
  ) => {
    onChange({ ...declarations, [field]: value })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 5: Supplier Eligibility Declarations
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Provide self-declared compliance details against the buyer&apos;s
          published eligibility thresholds.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            Self-Declared Information Only (Not Cryptographically Verified)
          </p>
          <p className="mt-0.5 leading-relaxed">
            Entering details here does not generate Midnight zero-knowledge
            proofs or verify credentials. Actual zero-knowledge proof
            verification will be connected in Phase 7.
          </p>
        </div>
      </div>

      {/* Buyer Requirements Summary */}
      <Card variant="muted" padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#0F172A]">
            Buyer Eligibility Thresholds
          </span>
          <Badge variant="amber" size="sm">
            {declarations.declarationStatus}
          </Badge>
        </div>
        <p className="mt-1.5 text-xs text-[#64748B]">
          Min. experience: {buyerRequirements.minimumYearsExperience} yrs · Min.
          warranty: {buyerRequirements.minimumWarrantyYears} yrs · Max delivery:{' '}
          {buyerRequirements.maxDeliveryDays} days
          {buyerRequirements.requiredCertifications.length > 0
            ? ` · Certifications: ${buyerRequirements.requiredCertifications.join(', ')}`
            : ''}
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Business Registration Number"
          value={declarations.businessRegistrationNumber}
          onChange={(e) =>
            update('businessRegistrationNumber', e.target.value)
          }
          error={errors.businessRegistrationNumber}
          required
        />

        <Select
          label="Self-Declaration Readiness"
          options={DECLARATION_STATUS_OPTIONS}
          value={declarations.declarationStatus}
          onChange={(e) =>
            update(
              'declarationStatus',
              e.target.value as EligibilityDeclarationStatus,
            )
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Years of Experience"
          type="number"
          min={0}
          value={String(declarations.yearsExperience)}
          onChange={(e) =>
            update('yearsExperience', Math.max(0, Number(e.target.value) || 0))
          }
          error={errors.yearsExperience}
          required
        />

        <Input
          label="Offered Warranty (Years)"
          type="number"
          min={0}
          value={String(declarations.offeredWarrantyYears)}
          onChange={(e) =>
            update(
              'offeredWarrantyYears',
              Math.max(0, Number(e.target.value) || 0),
            )
          }
          error={errors.offeredWarrantyYears}
          required
        />

        <Input
          label="Delivery Capability (Days)"
          type="number"
          min={1}
          value={String(declarations.deliveryCapabilityDays)}
          onChange={(e) =>
            update(
              'deliveryCapabilityDays',
              Math.max(1, Number(e.target.value) || 1),
            )
          }
          error={errors.deliveryCapabilityDays}
          required
        />
      </div>

      <Input
        label="Declared Certifications"
        placeholder="e.g. Authorized Hardware Reseller Letter, ISO 9001"
        value={declarations.certificationsDeclared}
        onChange={(e) => update('certificationsDeclared', e.target.value)}
      />

      {buyerRequirements.financialEligibilityNote && (
        <Input
          label="Financial Eligibility Declaration"
          helperText={`Buyer note: ${buyerRequirements.financialEligibilityNote}`}
          value={declarations.financialEligibilityDeclaration}
          onChange={(e) =>
            update('financialEligibilityDeclaration', e.target.value)
          }
        />
      )}

      <Textarea
        label="Additional Eligibility Notes"
        rows={2}
        value={declarations.notes}
        onChange={(e) => update('notes', e.target.value)}
      />
    </div>
  )
}

import type { FieldErrors } from '../../../types/auth'
import type { QuotationSupplierInfo } from '../../../types/quotation'
import type { SupplierInfoErrorField } from '../../../utils/quotationValidation'
import { Input, Textarea } from '../../ui'

export interface SupplierInformationStepProps {
  info: QuotationSupplierInfo
  errors: FieldErrors<SupplierInfoErrorField>
  onChange: (next: QuotationSupplierInfo) => void
}

export function SupplierInformationStep({
  info,
  errors,
  onChange,
}: SupplierInformationStepProps) {
  const update = <K extends keyof QuotationSupplierInfo>(
    field: K,
    value: QuotationSupplierInfo[K],
  ) => {
    onChange({ ...info, [field]: value })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 1: Supplier Information
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Confirm your organization and representative contact details
          prepopulated from your supplier profile.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Supplier Organization Name"
          value={info.organizationName}
          onChange={(e) => update('organizationName', e.target.value)}
          error={errors.organizationName}
          required
        />

        <Input
          label="Business Registration Number"
          value={info.registrationNumber}
          onChange={(e) => update('registrationNumber', e.target.value)}
          error={errors.registrationNumber}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Contact Person"
          value={info.contactPerson}
          onChange={(e) => update('contactPerson', e.target.value)}
          error={errors.contactPerson}
          required
        />

        <Input
          label="Contact Email"
          type="email"
          value={info.contactEmail}
          onChange={(e) => update('contactEmail', e.target.value)}
          error={errors.contactEmail}
          required
        />

        <Input
          label="Contact Phone"
          type="tel"
          value={info.contactPhone}
          onChange={(e) => update('contactPhone', e.target.value)}
          error={errors.contactPhone}
          required
        />
      </div>

      <Textarea
        label="Business Address"
        rows={3}
        value={info.businessAddress}
        onChange={(e) => update('businessAddress', e.target.value)}
        error={errors.businessAddress}
        required
      />
    </div>
  )
}

import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import type { FieldErrors } from '../../../types/auth'
import { PROCUREMENT_CATEGORIES } from '../../../types/procurement'
import type { ProcurementCategory } from '../../../types/procurement'
import type { TenderFormValues } from '../../../types/tender'
import type { BasicInfoErrorField } from '../../../utils/tenderValidation'
import { Input, Select, Textarea } from '../../ui'

export interface TenderBasicInfoProps {
  values: TenderFormValues
  errors: FieldErrors<BasicInfoErrorField>
  onFieldChange: <K extends keyof TenderFormValues>(
    field: K,
    value: TenderFormValues[K],
  ) => void
}

const CATEGORY_OPTIONS = PROCUREMENT_CATEGORIES.map((category) => ({
  value: category,
  label: category,
}))

export function TenderBasicInfo({
  values,
  errors,
  onFieldChange,
}: TenderBasicInfoProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 1: Basic Information
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Define the tender title, category, issuing department and primary
          procurement contact.
        </p>
      </div>

      <Input
        label="Tender Title"
        placeholder="e.g. Computer Laboratory Equipment Procurement"
        value={values.title}
        onChange={(e) => onFieldChange('title', e.target.value)}
        error={errors.title}
        required
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Procurement Category"
          placeholder="Select category"
          options={CATEGORY_OPTIONS}
          value={values.category}
          onChange={(e) =>
            onFieldChange('category', e.target.value as ProcurementCategory)
          }
          error={errors.category}
          required
        />

        <Input
          label="Organization Name"
          placeholder="e.g. Demo University"
          value={values.organizationName}
          disabled={isIntegrationMode}
          helperText={
            isIntegrationMode
              ? 'Assigned automatically by backend from your verified X-Organization-ID.'
              : undefined
          }
          onChange={(e) => onFieldChange('organizationName', e.target.value)}
          error={errors.organizationName}
          required={!isIntegrationMode}
        />
      </div>

      <Input
        label="Department / Unit"
        placeholder="e.g. Faculty of Computing & Engineering"
        value={values.department}
        helperText={
          isIntegrationMode
            ? 'Optional display field (not supported in Stage 2 Tender API payload).'
            : undefined
        }
        onChange={(e) => onFieldChange('department', e.target.value)}
        error={errors.department}
        required={!isIntegrationMode}
      />

      <Textarea
        label="Tender Description"
        rows={4}
        placeholder="Describe the procurement scope, intended use and expected deliverables..."
        value={values.description}
        onChange={(e) => onFieldChange('description', e.target.value)}
        error={errors.description}
        required
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Contact Person"
          placeholder="Procurement officer name"
          value={values.contactPerson}
          helperText={
            isIntegrationMode
              ? 'Demo display only (not sent to Stage 2 Tender API).'
              : undefined
          }
          onChange={(e) => onFieldChange('contactPerson', e.target.value)}
          error={errors.contactPerson}
          required={!isIntegrationMode}
        />

        <Input
          label="Contact Email"
          type="email"
          placeholder="procurement@organization.org"
          value={values.contactEmail}
          helperText={
            isIntegrationMode
              ? 'Demo display only (not sent to Stage 2 Tender API).'
              : undefined
          }
          onChange={(e) => onFieldChange('contactEmail', e.target.value)}
          error={errors.contactEmail}
          required={!isIntegrationMode}
        />
      </div>
    </div>
  )
}

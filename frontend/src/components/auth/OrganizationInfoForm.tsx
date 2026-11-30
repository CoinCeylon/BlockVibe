import { Building2, Hash } from 'lucide-react'
import {
  COUNTRY_OPTIONS,
  ORGANIZATION_TYPE_OPTIONS_BY_ROLE,
} from '../../data/mockUsers'
import type { FieldErrors, RegistrationDraft } from '../../types/auth'
import type { UserRole } from '../../types/common'
import type { OrganizationInfoField } from '../../utils/validators'
import { Input, Select, Textarea } from '../ui'

export interface OrganizationInfoFormProps {
  draft: RegistrationDraft
  errors: FieldErrors<OrganizationInfoField>
  onChange: (field: keyof RegistrationDraft, value: string) => void
}

const ROLE_COPY: Record<
  UserRole,
  { heading: string; regLabel: string; regPlaceholder: string; regRequired: boolean }
> = {
  buyer: {
    heading: 'Purchasing Organization Details',
    regLabel: 'Institutional / Entity Registration ID (Optional)',
    regPlaceholder: 'e.g. INST-2026-041',
    regRequired: false,
  },
  supplier: {
    heading: 'Supplier Business Details',
    regLabel: 'Business Registration Number',
    regPlaceholder: 'e.g. PV-00291844',
    regRequired: true,
  },
  auditor: {
    heading: 'Audit Practice / Oversight Details',
    regLabel: 'Audit Firm License / Authorization ID (Optional for Demo)',
    regPlaceholder: 'e.g. AUD-CA-8812',
    regRequired: false,
  },
}

export function OrganizationInfoForm({
  draft,
  errors,
  onChange,
}: OrganizationInfoFormProps) {
  const role: UserRole = draft.role || 'buyer'
  const copy = ROLE_COPY[role]
  const typeOptions = ORGANIZATION_TYPE_OPTIONS_BY_ROLE[role]

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          {copy.heading}
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Provide organizational details tailored to your selected {role} role.
        </p>
      </div>

      <Input
        label="Organization Name"
        placeholder="e.g. Colombo Institute of Technology"
        value={draft.organizationName}
        onChange={(e) => onChange('organizationName', e.target.value)}
        error={errors.organizationName}
        leftIcon={<Building2 className="h-4 w-4" aria-hidden="true" />}
        required
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Organization Type"
          placeholder="Select type"
          options={typeOptions}
          value={draft.organizationType}
          onChange={(e) => onChange('organizationType', e.target.value)}
          error={errors.organizationType}
          required
        />

        <Select
          label="Country"
          placeholder="Select country"
          options={COUNTRY_OPTIONS}
          value={draft.country}
          onChange={(e) => onChange('country', e.target.value)}
          error={errors.country}
          required
        />
      </div>

      <Input
        label={copy.regLabel}
        placeholder={copy.regPlaceholder}
        value={draft.registrationNumber}
        onChange={(e) => onChange('registrationNumber', e.target.value)}
        error={errors.registrationNumber}
        leftIcon={<Hash className="h-4 w-4" aria-hidden="true" />}
        required={copy.regRequired}
      />

      <Textarea
        label="Organization Address"
        rows={3}
        placeholder="Street address, city, postal code"
        value={draft.organizationAddress}
        onChange={(e) => onChange('organizationAddress', e.target.value)}
        error={errors.organizationAddress}
        required
      />
    </div>
  )
}

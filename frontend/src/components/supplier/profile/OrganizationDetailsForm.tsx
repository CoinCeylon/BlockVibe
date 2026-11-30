import { COUNTRY_OPTIONS } from '../../../data/mockUsers'
import { PROCUREMENT_CATEGORIES } from '../../../types/procurement'
import type { ProcurementCategory } from '../../../types/procurement'
import type { SupplierProfile } from '../../../types/supplier'
import { Card, CardHeader, CardTitle, Input, Select, Textarea } from '../../ui'

export interface OrganizationDetailsFormProps {
  profile: SupplierProfile
  onChange: (next: SupplierProfile) => void
}

const BUSINESS_CATEGORY_OPTIONS = PROCUREMENT_CATEGORIES.map((c) => ({
  value: c,
  label: c,
}))

export function OrganizationDetailsForm({
  profile,
  onChange,
}: OrganizationDetailsFormProps) {
  const update = <K extends keyof SupplierProfile>(
    field: K,
    value: SupplierProfile[K],
  ) => {
    onChange({ ...profile, [field]: value })
  }

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Organization &amp; Contact Information</CardTitle>
      </CardHeader>

      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Organization Name"
            value={profile.organizationName}
            onChange={(e) => update('organizationName', e.target.value)}
            required
          />
          <Select
            label="Primary Business Category"
            options={BUSINESS_CATEGORY_OPTIONS}
            value={profile.businessCategory}
            onChange={(e) =>
              update(
                'businessCategory',
                e.target.value as ProcurementCategory,
              )
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Business Registration Number"
            value={profile.registrationNumber}
            onChange={(e) => update('registrationNumber', e.target.value)}
          />
          <Select
            label="Country"
            options={COUNTRY_OPTIONS}
            value={profile.country}
            onChange={(e) => update('country', e.target.value)}
          />
          <Input
            label="Years of Experience"
            type="number"
            min={0}
            value={String(profile.yearsExperience)}
            onChange={(e) =>
              update(
                'yearsExperience',
                Math.max(0, Number(e.target.value) || 0),
              )
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Contact Person"
            value={profile.contactPerson}
            onChange={(e) => update('contactPerson', e.target.value)}
          />
          <Input
            label="Contact Email"
            type="email"
            value={profile.contactEmail}
            onChange={(e) => update('contactEmail', e.target.value)}
          />
          <Input
            label="Contact Phone"
            type="tel"
            value={profile.contactPhone}
            onChange={(e) => update('contactPhone', e.target.value)}
          />
        </div>

        <Textarea
          label="Organization Address"
          rows={2}
          value={profile.address}
          onChange={(e) => update('address', e.target.value)}
        />
      </div>
    </Card>
  )
}

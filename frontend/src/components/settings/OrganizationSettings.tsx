import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { OrganizationSettingsState } from '../../types/settings'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'

interface OrganizationSettingsProps {
  values: OrganizationSettingsState
  onChange: (next: OrganizationSettingsState) => void
}

export function OrganizationSettings({
  values,
  onChange,
}: OrganizationSettingsProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Organization Details
        </h3>
        {isIntegrationMode ? (
          <Badge variant="neutral" size="sm">
            Awaiting Backend API
          </Badge>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-[#64748B]">
        {isIntegrationMode
          ? 'Verified organization metadata comes from your active membership context. Organization update endpoints await backend integration.'
          : 'Institutional metadata used for tender headers, supplier profiles, and audit reports.'}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Organization Name"
          value={values.organizationName}
          disabled={isIntegrationMode}
          onChange={(e) =>
            onChange({ ...values, organizationName: e.target.value })
          }
        />
        <Input
          label="Organization Type"
          value={values.organizationType}
          disabled={isIntegrationMode}
          onChange={(e) =>
            onChange({ ...values, organizationType: e.target.value })
          }
        />
        <Input
          label="Registration Number"
          value={values.registrationNumber}
          disabled={isIntegrationMode}
          onChange={(e) =>
            onChange({ ...values, registrationNumber: e.target.value })
          }
        />
        <Input
          label="Country"
          value={values.country}
          disabled={isIntegrationMode}
          onChange={(e) => onChange({ ...values, country: e.target.value })}
        />
        <div className="sm:col-span-2">
          <Input
            label="Business Address"
            value={values.address}
            disabled={isIntegrationMode}
            onChange={(e) => onChange({ ...values, address: e.target.value })}
          />
        </div>
      </div>
    </Card>
  )
}

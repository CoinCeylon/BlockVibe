import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { AccountSettingsState } from '../../types/settings'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'

interface AccountSettingsProps {
  values: AccountSettingsState
  email: string
  onChange: (next: AccountSettingsState) => void
}

export function AccountSettings({
  values,
  email,
  onChange,
}: AccountSettingsProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Account Profile
        </h3>
        {isIntegrationMode ? (
          <Badge variant="emerald" size="sm">
            PATCH /auth/profile
          </Badge>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-[#64748B]">
        {isIntegrationMode
          ? 'Full Name and Contact Phone are synced with the backend profile API. Leave Phone empty to clear it.'
          : 'Manage representative contact details displayed across procurement activity records.'}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Full Name"
          value={values.fullName}
          onChange={(e) => onChange({ ...values, fullName: e.target.value })}
          required={isIntegrationMode}
        />
        <Input
          label="Account Email"
          value={email}
          disabled
          helperText={
            isIntegrationMode
              ? 'Email change API is pending backend support.'
              : 'Session identity is governed by authentication.'
          }
        />
        <Input
          label="Contact Phone"
          value={values.phone}
          placeholder={isIntegrationMode ? 'Optional (leave blank to clear)' : undefined}
          onChange={(e) => onChange({ ...values, phone: e.target.value })}
        />
        <Input
          label="Role / Title"
          value={values.jobTitle}
          disabled={isIntegrationMode}
          helperText={
            isIntegrationMode
              ? 'Roles and memberships are backend-verified only.'
              : undefined
          }
          onChange={(e) => onChange({ ...values, jobTitle: e.target.value })}
        />
      </div>
    </Card>
  )
}

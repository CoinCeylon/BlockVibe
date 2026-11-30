import type { AccountSettingsState } from '../../types/settings'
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
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Account Profile
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Manage representative contact details displayed across procurement
        activity records.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Full Name"
          value={values.fullName}
          onChange={(e) => onChange({ ...values, fullName: e.target.value })}
        />
        <Input
          label="Account Email"
          value={email}
          disabled
          helperText="Session identity is governed by authentication."
        />
        <Input
          label="Contact Phone"
          value={values.phone}
          onChange={(e) => onChange({ ...values, phone: e.target.value })}
        />
        <Input
          label="Role / Title"
          value={values.jobTitle}
          onChange={(e) => onChange({ ...values, jobTitle: e.target.value })}
        />
      </div>
    </Card>
  )
}

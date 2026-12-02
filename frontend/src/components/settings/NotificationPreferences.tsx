import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { NotificationPreferencesState } from '../../types/settings'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

interface NotificationPreferencesProps {
  values: NotificationPreferencesState
  onChange: (next: NotificationPreferencesState) => void
}

const PREF_LABELS: Array<{
  key: keyof NotificationPreferencesState
  label: string
}> = [
  {
    key: 'tenderDeadlineAlerts',
    label: 'Tender publication & submission deadlines',
  },
  {
    key: 'quotationReceivedAlerts',
    label: 'Quotation receipt & evaluation alerts',
  },
  {
    key: 'verificationStatusAlerts',
    label: 'Midnight eligibility verification updates',
  },
  {
    key: 'deliveryInspectionAlerts',
    label: 'Delivery submissions & inspections',
  },
  {
    key: 'escrowSettlementAlerts',
    label: 'Escrow funding & payment releases',
  },
]

export function NotificationPreferences({
  values,
  onChange,
}: NotificationPreferencesProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Notification Preferences
        </h3>
        {isIntegrationMode ? (
          <Badge variant="neutral" size="sm">
            Awaiting Backend API
          </Badge>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-[#64748B]">
        {isIntegrationMode
          ? 'Server-side notification preference APIs are pending backend integration.'
          : 'Choose which procurement lifecycle alerts appear in the header panel.'}
      </p>

      <div className="mt-4 space-y-2.5">
        {PREF_LABELS.map(({ key, label }) => (
          <label
            key={String(key)}
            className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A]"
          >
            <input
              type="checkbox"
              disabled={isIntegrationMode}
              checked={values[key]}
              onChange={(e) =>
                onChange({ ...values, [key]: e.target.checked })
              }
              className="h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </Card>
  )
}

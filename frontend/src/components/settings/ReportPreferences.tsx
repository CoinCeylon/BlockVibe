import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { ReportPreferencesState } from '../../types/settings'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'

interface ReportPreferencesProps {
  values: ReportPreferencesState
  onChange: (next: ReportPreferencesState) => void
}

export function ReportPreferences({
  values,
  onChange,
}: ReportPreferencesProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Audit Report &amp; Export Preferences
        </h3>
        {isIntegrationMode ? (
          <Badge variant="neutral" size="sm">
            Awaiting Backend API
          </Badge>
        ) : null}
      </div>
      <p className="mt-0.5 text-xs text-[#64748B]">
        {isIntegrationMode
          ? 'Audit report export configuration awaits backend oversight endpoints.'
          : 'Configure assurance report formatting and export defaults.'}
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Select
          label="Default Export Format"
          disabled={isIntegrationMode}
          value={values.defaultExportFormat}
          onChange={(e) =>
            onChange({
              ...values,
              defaultExportFormat: e.target
                .value as ReportPreferencesState['defaultExportFormat'],
            })
          }
          options={[
            { label: 'Print / Save as PDF', value: 'PDF' },
            { label: 'Formula-Safe CSV Export', value: 'CSV' },
          ]}
        />
        <Input
          label="Report Header Label"
          disabled={isIntegrationMode}
          value={values.reportHeaderLabel}
          onChange={(e) =>
            onChange({ ...values, reportHeaderLabel: e.target.value })
          }
        />
        <label className="flex items-center gap-2.5 text-xs text-[#0F172A]">
          <input
            type="checkbox"
            disabled={isIntegrationMode}
            checked={values.includeTimelineInReports}
            onChange={(e) =>
              onChange({
                ...values,
                includeTimelineInReports: e.target.checked,
              })
            }
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span>Include full chronological event history in printed PDFs</span>
        </label>
        <label className="flex items-center gap-2.5 text-xs text-[#0F172A]">
          <input
            type="checkbox"
            disabled={isIntegrationMode}
            checked={values.includeDisclosureNotice}
            onChange={(e) =>
              onChange({ ...values, includeDisclosureNotice: e.target.checked })
            }
            className="h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span>Include demo &amp; disclosure scope banner in exports</span>
        </label>
      </div>
    </Card>
  )
}

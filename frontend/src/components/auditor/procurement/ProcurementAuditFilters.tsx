import type { AuditFilterState, AuditorProcurementRecordSummary } from '../../../types/audit'
import { Input } from '../../ui/Input'
import { Select } from '../../ui/Select'

interface ProcurementAuditFiltersProps {
  filters: AuditFilterState
  summaries: AuditorProcurementRecordSummary[]
  onChange: (next: AuditFilterState) => void
}

export function ProcurementAuditFilters({
  filters,
  summaries,
  onChange,
}: ProcurementAuditFiltersProps) {
  const categories = Array.from(new Set(summaries.map((s) => s.category)))
  const orgs = Array.from(
    new Set(summaries.map((s) => s.purchasingOrganization)),
  )

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
      <div className="lg:col-span-2">
        <Input
          placeholder="Search tender ref or title..."
          value={filters.search}
          onChange={(e) => onChange({ ...filters, search: e.target.value })}
        />
      </div>
      <Select
        value={filters.organization}
        onChange={(e) => onChange({ ...filters, organization: e.target.value })}
        options={[
          { label: 'All Organizations', value: 'All' },
          ...orgs.map((o) => ({ label: o, value: o })),
        ]}
      />
      <Select
        value={filters.category}
        onChange={(e) => onChange({ ...filters, category: e.target.value })}
        options={[
          { label: 'All Categories', value: 'All' },
          ...categories.map((c) => ({ label: c, value: c })),
        ]}
      />
      <Select
        value={filters.status}
        onChange={(e) => onChange({ ...filters, status: e.target.value })}
        options={[
          { label: 'All Statuses', value: 'All' },
          { label: 'Draft', value: 'Draft' },
          { label: 'Open', value: 'Open' },
          { label: 'Closed', value: 'Closed' },
          { label: 'Under Evaluation', value: 'Under Evaluation' },
          { label: 'Awarded', value: 'Awarded' },
          { label: 'Completed', value: 'Completed' },
          { label: 'Cancelled', value: 'Cancelled' },
        ]}
      />
      <Select
        value={filters.sortBy}
        onChange={(e) =>
          onChange({
            ...filters,
            sortBy: e.target.value as AuditFilterState['sortBy'],
          })
        }
        options={[
          { label: 'Newest First', value: 'updated_desc' },
          { label: 'Oldest First', value: 'updated_asc' },
          { label: 'Tender Ref (A–Z)', value: 'reference_asc' },
        ]}
      />
      <Input
        label="Created From"
        type="date"
        value={filters.dateFrom}
        onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
      />
      <Input
        label="Created To"
        type="date"
        value={filters.dateTo}
        onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
      />
    </div>
  )
}

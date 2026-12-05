import { DELIVERY_STATUSES, type DeliveryFilterState } from '../../types/delivery'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'

interface DeliveryFiltersProps {
  filters: DeliveryFilterState
  onChange: (next: DeliveryFilterState) => void
}

export function DeliveryFilters({ filters, onChange }: DeliveryFiltersProps) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <Input
        placeholder="Search delivery ref, contract, tender, supplier..."
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
      />
      <Select
        value={filters.status}
        onChange={(e) =>
          onChange({
            ...filters,
            status: e.target.value as DeliveryFilterState['status'],
          })
        }
        options={[
          { label: 'All Delivery Statuses', value: 'All' },
          ...DELIVERY_STATUSES.map((s) => ({ label: s, value: s })),
        ]}
      />
      <Select
        value={filters.sortBy}
        onChange={(e) =>
          onChange({
            ...filters,
            sortBy: e.target.value as DeliveryFilterState['sortBy'],
          })
        }
        options={[
          { label: 'Newest Activity First', value: 'updated_desc' },
          { label: 'Oldest Activity First', value: 'updated_asc' },
          { label: 'Expected Delivery Date', value: 'expected_asc' },
        ]}
      />
    </div>
  )
}

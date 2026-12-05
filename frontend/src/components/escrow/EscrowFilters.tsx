import type { EscrowFilterState, EscrowRecord } from '../../types/escrow'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'

interface EscrowFiltersProps {
  filters: EscrowFilterState
  escrows: EscrowRecord[]
  onChange: (next: EscrowFilterState) => void
}

export function EscrowFilters({
  filters,
  escrows,
  onChange,
}: EscrowFiltersProps) {
  const uniqueSuppliers = Array.from(
    new Map(escrows.map((e) => [e.supplierId, e.supplierName])).entries(),
  )

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Input
        placeholder="Search tender, contract, escrow ref..."
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
      />
      <Select
        value={filters.status}
        onChange={(e) =>
          onChange({
            ...filters,
            status: e.target.value as EscrowFilterState['status'],
          })
        }
        options={[
          { label: 'All Escrow Statuses', value: 'All' },
          { label: 'Awaiting Funding', value: 'Awaiting Funding' },
          { label: 'Funded', value: 'Funded' },
          { label: 'Awaiting Delivery', value: 'Awaiting Delivery' },
          { label: 'Delivery Confirmed', value: 'Delivery Confirmed' },
          { label: 'Released', value: 'Released' },
          { label: 'Refunded', value: 'Refunded' },
          { label: 'Disputed', value: 'Disputed' },
          { label: 'Failed', value: 'Failed' },
        ]}
      />
      <Select
        value={filters.supplierId}
        onChange={(e) => onChange({ ...filters, supplierId: e.target.value })}
        options={[
          { label: 'All Awarded Suppliers', value: 'All' },
          ...uniqueSuppliers.map(([id, name]) => ({
            label: name,
            value: id,
          })),
        ]}
      />
      <Select
        value={filters.sortBy}
        onChange={(e) =>
          onChange({
            ...filters,
            sortBy: e.target.value as EscrowFilterState['sortBy'],
          })
        }
        options={[
          { label: 'Newest Activity First', value: 'updated_desc' },
          { label: 'Oldest Activity First', value: 'updated_asc' },
          { label: 'Contract Value: High to Low', value: 'amount_desc' },
          { label: 'Contract Value: Low to High', value: 'amount_asc' },
        ]}
      />
    </div>
  )
}

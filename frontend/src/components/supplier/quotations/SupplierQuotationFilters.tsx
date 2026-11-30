import { RotateCcw, Search } from 'lucide-react'
import { QUOTATION_STATUSES } from '../../../types/quotation'
import type { QuotationSubmissionStatus } from '../../../types/quotation'
import { Button, Card, Input, Select } from '../../ui'

export type SupplierQuotationSort =
  | 'updated_desc'
  | 'amount_asc'
  | 'amount_desc'
  | 'deadline_asc'

export type SupplierDateFilter = 'ALL' | 'LAST_7_DAYS' | 'LAST_30_DAYS'

export interface SupplierQuotationFiltersProps {
  searchQuery: string
  statusFilter: QuotationSubmissionStatus | 'ALL'
  dateFilter: SupplierDateFilter
  sortBy: SupplierQuotationSort
  resultCount: number
  onSearchChange: (val: string) => void
  onStatusChange: (val: QuotationSubmissionStatus | 'ALL') => void
  onDateFilterChange: (val: SupplierDateFilter) => void
  onSortChange: (val: SupplierQuotationSort) => void
  onClearFilters: () => void
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  ...QUOTATION_STATUSES.map((status) => ({ value: status, label: status })),
]

const DATE_OPTIONS = [
  { value: 'ALL', label: 'Any Time' },
  { value: 'LAST_7_DAYS', label: 'Updated in last 7 days' },
  { value: 'LAST_30_DAYS', label: 'Updated in last 30 days' },
]

const SORT_OPTIONS = [
  { value: 'updated_desc', label: 'Recently Updated' },
  { value: 'deadline_asc', label: 'Tender Deadline (Soonest)' },
  { value: 'amount_asc', label: 'Quoted Amount (Lowest)' },
  { value: 'amount_desc', label: 'Quoted Amount (Highest)' },
]

export function SupplierQuotationFilters({
  searchQuery,
  statusFilter,
  dateFilter,
  sortBy,
  resultCount,
  onSearchChange,
  onStatusChange,
  onDateFilterChange,
  onSortChange,
  onClearFilters,
}: SupplierQuotationFiltersProps) {
  const hasFilters =
    Boolean(searchQuery.trim()) ||
    statusFilter !== 'ALL' ||
    dateFilter !== 'ALL' ||
    sortBy !== 'updated_desc'

  return (
    <Card variant="default" padding="md">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Input
            label="Search My Quotations"
            placeholder="Quotation ref (QT-2026-...) or tender title"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) =>
              onStatusChange(
                e.target.value as QuotationSubmissionStatus | 'ALL',
              )
            }
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            label="Date Range"
            options={DATE_OPTIONS}
            value={dateFilter}
            onChange={(e) =>
              onDateFilterChange(e.target.value as SupplierDateFilter)
            }
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            label="Sort By"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={(e) =>
              onSortChange(e.target.value as SupplierQuotationSort)
            }
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-xs">
        <p className="font-medium text-[#64748B]">
          Showing{' '}
          <span className="font-semibold text-[#0F172A]">{resultCount}</span>{' '}
          {resultCount === 1 ? 'quotation' : 'quotations'}
        </p>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClearFilters}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Clear Filters
          </Button>
        )}
      </div>
    </Card>
  )
}

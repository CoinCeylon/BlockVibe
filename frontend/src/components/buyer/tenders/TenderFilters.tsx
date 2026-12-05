import { RotateCcw, Search } from 'lucide-react'
import {
  PROCUREMENT_CATEGORIES,
  TENDER_STATUSES,
} from '../../../types/procurement'
import type { ProcurementCategory, TenderStatus } from '../../../types/procurement'
import { Button, Card, Input, Select } from '../../ui'

export type TenderSortField =
  | 'createdAt_desc'
  | 'deadline_asc'
  | 'budget_desc'
  | 'budget_asc'

export interface TenderFiltersProps {
  searchQuery: string
  categoryFilter: ProcurementCategory | 'ALL'
  statusFilter: TenderStatus | 'ALL'
  sortBy: TenderSortField
  resultCount: number
  onSearchChange: (value: string) => void
  onCategoryChange: (value: ProcurementCategory | 'ALL') => void
  onStatusChange: (value: TenderStatus | 'ALL') => void
  onSortChange: (value: TenderSortField) => void
  onClearFilters: () => void
}

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  ...PROCUREMENT_CATEGORIES.map((category) => ({
    value: category,
    label: category,
  })),
]

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Statuses' },
  ...TENDER_STATUSES.map((status) => ({
    value: status,
    label: status,
  })),
]

const SORT_OPTIONS = [
  { value: 'createdAt_desc', label: 'Newest Created' },
  { value: 'deadline_asc', label: 'Submission Deadline (Soonest)' },
  { value: 'budget_desc', label: 'Budget (Highest LKR)' },
  { value: 'budget_asc', label: 'Budget (Lowest LKR)' },
]

export function TenderFilters({
  searchQuery,
  categoryFilter,
  statusFilter,
  sortBy,
  resultCount,
  onSearchChange,
  onCategoryChange,
  onStatusChange,
  onSortChange,
  onClearFilters,
}: TenderFiltersProps) {
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    sortBy !== 'createdAt_desc'

  return (
    <Card variant="default" padding="md">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Input
            label="Search Tenders"
            placeholder="Search by title or reference (e.g. FT-2026-001)"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            label="Category"
            options={CATEGORY_OPTIONS}
            value={categoryFilter}
            onChange={(e) =>
              onCategoryChange(e.target.value as ProcurementCategory | 'ALL')
            }
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            label="Status"
            options={STATUS_OPTIONS}
            value={statusFilter}
            onChange={(e) =>
              onStatusChange(e.target.value as TenderStatus | 'ALL')
            }
          />
        </div>

        <div className="lg:col-span-3">
          <Select
            label="Sort By"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as TenderSortField)}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3.5 text-xs">
        <p className="font-medium text-[#64748B]">
          Showing{' '}
          <span className="font-semibold text-[#0F172A]">{resultCount}</span>{' '}
          {resultCount === 1 ? 'tender' : 'tenders'}
        </p>

        {hasActiveFilters && (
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

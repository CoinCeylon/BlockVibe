import { LayoutGrid, List, RotateCcw, Search } from 'lucide-react'
import { PROCUREMENT_CATEGORIES } from '../../../types/procurement'
import type { ProcurementCategory } from '../../../types/procurement'
import { Button, Card, Input, Select } from '../../ui'

export type BudgetRangeFilter = 'ALL' | 'UNDER_1M' | '1M_TO_2_5M' | 'OVER_2_5M'
export type DeadlineFilter = 'ALL' | 'NEXT_7_DAYS' | 'NEXT_30_DAYS'
export type AvailableTenderSort = 'newest' | 'closing_soon' | 'budget_desc'

export interface AvailableTenderFiltersProps {
  searchQuery: string
  categoryFilter: ProcurementCategory | 'ALL'
  budgetRange: BudgetRangeFilter
  deadlineFilter: DeadlineFilter
  sortBy: AvailableTenderSort
  viewMode: 'grid' | 'list'
  resultCount: number
  onSearchChange: (val: string) => void
  onCategoryChange: (val: ProcurementCategory | 'ALL') => void
  onBudgetRangeChange: (val: BudgetRangeFilter) => void
  onDeadlineFilterChange: (val: DeadlineFilter) => void
  onSortChange: (val: AvailableTenderSort) => void
  onViewModeChange: (mode: 'grid' | 'list') => void
  onClearFilters: () => void
}

const CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  ...PROCUREMENT_CATEGORIES.map((c) => ({ value: c, label: c })),
]

const BUDGET_OPTIONS = [
  { value: 'ALL', label: 'Any Budget' },
  { value: 'UNDER_1M', label: 'Under LKR 1,000,000' },
  { value: '1M_TO_2_5M', label: 'LKR 1,000,000 – 2,500,000' },
  { value: 'OVER_2_5M', label: 'Above LKR 2,500,000' },
]

const DEADLINE_OPTIONS = [
  { value: 'ALL', label: 'All Deadlines' },
  { value: 'NEXT_7_DAYS', label: 'Closing within 7 days' },
  { value: 'NEXT_30_DAYS', label: 'Closing within 30 days' },
]

const SORT_OPTIONS = [
  { value: 'closing_soon', label: 'Closing Soonest' },
  { value: 'newest', label: 'Newest Published' },
  { value: 'budget_desc', label: 'Highest Budget (LKR)' },
]

export function AvailableTenderFilters({
  searchQuery,
  categoryFilter,
  budgetRange,
  deadlineFilter,
  sortBy,
  viewMode,
  resultCount,
  onSearchChange,
  onCategoryChange,
  onBudgetRangeChange,
  onDeadlineFilterChange,
  onSortChange,
  onViewModeChange,
  onClearFilters,
}: AvailableTenderFiltersProps) {
  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    categoryFilter !== 'ALL' ||
    budgetRange !== 'ALL' ||
    deadlineFilter !== 'ALL'

  return (
    <Card variant="default" padding="md">
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <Input
            label="Search Open Tenders"
            placeholder="Title, category or reference (e.g. FT-2026-001)"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div className="lg:col-span-2">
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
            label="Budget Range"
            options={BUDGET_OPTIONS}
            value={budgetRange}
            onChange={(e) =>
              onBudgetRangeChange(e.target.value as BudgetRangeFilter)
            }
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            label="Deadline"
            options={DEADLINE_OPTIONS}
            value={deadlineFilter}
            onChange={(e) =>
              onDeadlineFilterChange(e.target.value as DeadlineFilter)
            }
          />
        </div>

        <div className="lg:col-span-2">
          <Select
            label="Sort By"
            options={SORT_OPTIONS}
            value={sortBy}
            onChange={(e) =>
              onSortChange(e.target.value as AvailableTenderSort)
            }
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-3.5 text-xs">
        <div className="flex items-center gap-3">
          <p className="font-medium text-[#64748B]">
            Showing{' '}
            <span className="font-semibold text-[#0F172A]">{resultCount}</span>{' '}
            open {resultCount === 1 ? 'tender' : 'tenders'}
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

        <div className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-1">
          <button
            type="button"
            onClick={() => onViewModeChange('grid')}
            aria-label="Grid view"
            aria-pressed={viewMode === 'grid'}
            className={`cursor-pointer rounded-md p-1.5 transition-colors ${
              viewMode === 'grid'
                ? 'bg-white text-[#0F172A] shadow-2xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('list')}
            aria-label="List view"
            aria-pressed={viewMode === 'list'}
            className={`cursor-pointer rounded-md p-1.5 transition-colors ${
              viewMode === 'list'
                ? 'bg-white text-[#0F172A] shadow-2xs'
                : 'text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </Card>
  )
}

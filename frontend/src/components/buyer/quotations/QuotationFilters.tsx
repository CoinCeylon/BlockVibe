import { RotateCcw, Search } from 'lucide-react'
import { QUOTATION_STATUSES } from '../../../types/quotation'
import type { QuotationSubmissionStatus } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import { Button, Card, Input, Select } from '../../ui'

export interface QuotationFiltersProps {
  searchQuery: string
  tenderFilter: string
  statusFilter: QuotationSubmissionStatus | 'ALL'
  tenders: Tender[]
  resultCount: number
  onSearchChange: (value: string) => void
  onTenderChange: (value: string) => void
  onStatusChange: (value: QuotationSubmissionStatus | 'ALL') => void
  onClearFilters: () => void
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Submission Statuses' },
  ...QUOTATION_STATUSES.map((status) => ({
    value: status,
    label: status,
  })),
]

export function QuotationFilters({
  searchQuery,
  tenderFilter,
  statusFilter,
  tenders,
  resultCount,
  onSearchChange,
  onTenderChange,
  onStatusChange,
  onClearFilters,
}: QuotationFiltersProps) {
  const tenderOptions = [
    { value: 'ALL', label: 'All Tenders' },
    ...tenders.map((tender) => ({
      value: tender.id,
      label: `${tender.reference} — ${tender.title}`,
    })),
  ]

  const hasFilters =
    Boolean(searchQuery.trim()) ||
    tenderFilter !== 'ALL' ||
    statusFilter !== 'ALL'

  return (
    <Card variant="default" padding="md">
      <div className="grid gap-3 md:grid-cols-3">
        <Input
          label="Search Submissions"
          placeholder="Search by submission ID or tender reference..."
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        />

        <Select
          label="Filter by Tender"
          options={tenderOptions}
          value={tenderFilter}
          onChange={(e) => onTenderChange(e.target.value)}
        />

        <Select
          label="Submission Status"
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(e) =>
            onStatusChange(e.target.value as QuotationSubmissionStatus | 'ALL')
          }
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-xs">
        <p className="font-medium text-[#64748B]">
          Showing{' '}
          <span className="font-semibold text-[#0F172A]">{resultCount}</span>{' '}
          {resultCount === 1 ? 'quotation record' : 'quotation records'}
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

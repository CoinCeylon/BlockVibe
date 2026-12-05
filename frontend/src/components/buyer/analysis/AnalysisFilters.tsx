import { RotateCcw, Search } from 'lucide-react'
import { ANALYSIS_STATUSES } from '../../../types/analysis'
import type { DocumentAnalysisStatus } from '../../../types/analysis'
import type { Tender } from '../../../types/tender'
import { Button, Card, Input, Select } from '../../ui'

export interface AnalysisFiltersProps {
  selectedTenderId: string
  statusFilter: DocumentAnalysisStatus | 'ALL'
  searchQuery: string
  tenders: Tender[]
  resultCount: number
  onTenderChange: (tenderId: string) => void
  onStatusChange: (status: DocumentAnalysisStatus | 'ALL') => void
  onSearchChange: (query: string) => void
  onClearFilters: () => void
}

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All Analysis Statuses' },
  ...ANALYSIS_STATUSES.map((status) => ({ value: status, label: status })),
]

export function AnalysisFilters({
  selectedTenderId,
  statusFilter,
  searchQuery,
  tenders,
  resultCount,
  onTenderChange,
  onStatusChange,
  onSearchChange,
  onClearFilters,
}: AnalysisFiltersProps) {
  const tenderOptions = [
    { value: 'ALL', label: 'All Tenders' },
    ...tenders
      .filter((t) => t.status !== 'Draft')
      .map((t) => ({
        value: t.id,
        label: `${t.reference} — ${t.title} (${t.status})`,
      })),
  ]

  const hasActiveFilters =
    selectedTenderId !== 'ALL' ||
    statusFilter !== 'ALL' ||
    Boolean(searchQuery.trim())

  return (
    <Card variant="default" padding="md">
      <div className="grid gap-3 md:grid-cols-3">
        <Select
          label="Tender Selector"
          options={tenderOptions}
          value={selectedTenderId}
          onChange={(e) => onTenderChange(e.target.value)}
        />

        <Select
          label="Analysis Status"
          options={STATUS_OPTIONS}
          value={statusFilter}
          onChange={(e) =>
            onStatusChange(e.target.value as DocumentAnalysisStatus | 'ALL')
          }
        />

        <Input
          label="Search Quotation Reference"
          placeholder="Search QT-2026-..., SUB-..., or document name"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5 text-xs">
        <p className="font-medium text-[#64748B]">
          Showing{' '}
          <span className="font-semibold text-[#0F172A]">{resultCount}</span>{' '}
          document analysis {resultCount === 1 ? 'record' : 'records'}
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

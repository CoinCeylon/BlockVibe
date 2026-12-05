import { Download, RotateCcw } from 'lucide-react'
import type { ComparisonRow } from '../../../types/comparison'
import { cn } from '../../../utils/cn'
import { Button, Card } from '../../ui'

export interface ComparisonFiltersProps {
  allRows: ComparisonRow[]
  selectedIds: string[]
  onToggleQuotation: (quotationId: string) => void
  onResetSelection: () => void
  onExportCsv: () => void
}

export function ComparisonFilters({
  allRows,
  selectedIds,
  onToggleQuotation,
  onResetSelection,
  onExportCsv,
}: ComparisonFiltersProps) {
  return (
    <Card variant="default" padding="md">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Supplier Selection Controls
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Toggle quotations to focus side-by-side comparison (none selected =
            compare all)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetSelection}
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Show All ({allRows.length})
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={allRows.length === 0}
            onClick={onExportCsv}
            leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Export CSV Report
          </Button>
        </div>
      </div>

      <div className="mt-3.5 flex flex-wrap gap-2">
        {allRows.map((row) => {
          const isSelected = selectedIds.includes(row.quotationId)
          return (
            <button
              key={row.quotationId}
              type="button"
              onClick={() => onToggleQuotation(row.quotationId)}
              aria-pressed={isSelected}
              className={cn(
                'cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors',
                isSelected
                  ? 'border-[#10B981] bg-emerald-50 text-[#059669]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-slate-300',
              )}
            >
              {row.supplierName} ({row.quotationReference})
            </button>
          )
        })}
      </div>
    </Card>
  )
}

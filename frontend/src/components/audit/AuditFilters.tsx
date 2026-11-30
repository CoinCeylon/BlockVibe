import { Download } from 'lucide-react'
import { Button } from '../ui/Button'
import { Input } from '../ui/Input'
import { Select } from '../ui/Select'

interface AuditFiltersProps {
  search: string
  category: string
  onSearchChange: (val: string) => void
  onCategoryChange: (val: string) => void
  onExportCsv?: () => void
}

export function AuditFilters({
  search,
  category,
  onSearchChange,
  onCategoryChange,
  onExportCsv,
}: AuditFiltersProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          placeholder="Search tender ref, actor, outcome, description..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        <Select
          value={category}
          onChange={(e) => onCategoryChange(e.target.value)}
          options={[
            { label: 'All Categories', value: 'All' },
            { label: 'Tender', value: 'Tender' },
            { label: 'Quotation', value: 'Quotation' },
            { label: 'Verification', value: 'Verification' },
            { label: 'Evaluation', value: 'Evaluation' },
            { label: 'Contract', value: 'Contract' },
            { label: 'Delivery', value: 'Delivery' },
            { label: 'Escrow', value: 'Escrow' },
          ]}
        />
      </div>
      {onExportCsv ? (
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={onExportCsv}
        >
          Export CSV
        </Button>
      ) : null}
    </div>
  )
}

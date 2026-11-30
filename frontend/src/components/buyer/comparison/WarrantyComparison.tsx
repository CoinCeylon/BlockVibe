import { CheckCircle2, XCircle } from 'lucide-react'
import type { ComparisonRow } from '../../../types/comparison'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface WarrantyComparisonProps {
  rows: ComparisonRow[]
  minWarrantyYears: number
}

export function WarrantyComparison({
  rows,
  minWarrantyYears,
}: WarrantyComparisonProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Warranty Comparison</CardTitle>
        <CardDescription>
          Required minimum: at least {minWarrantyYears}{' '}
          {minWarrantyYears === 1 ? 'year' : 'years'}
        </CardDescription>
      </CardHeader>

      <ul className="space-y-2.5">
        {rows.map((row) => {
          const passes = row.warrantyYears >= minWarrantyYears
          return (
            <li
              key={row.quotationId}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold text-[#0F172A]">
                  {row.supplierName}
                </p>
                <p className="font-mono text-[11px] text-[#64748B]">
                  {row.quotationReference}
                </p>
              </div>
              <Badge
                variant={passes ? 'emerald' : 'red'}
                size="sm"
                icon={
                  passes ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-3 w-3" aria-hidden="true" />
                  )
                }
              >
                {row.warrantyYears} {row.warrantyYears === 1 ? 'year' : 'years'}
              </Badge>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

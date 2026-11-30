import { CheckCircle2, XCircle } from 'lucide-react'
import type { ComparisonRow } from '../../../types/comparison'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface DeliveryComparisonProps {
  rows: ComparisonRow[]
  maxDeliveryDays: number
}

export function DeliveryComparison({
  rows,
  maxDeliveryDays,
}: DeliveryComparisonProps) {
  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Delivery Duration Comparison</CardTitle>
        <CardDescription>
          Required ceiling: maximum {maxDeliveryDays} days
        </CardDescription>
      </CardHeader>

      <ul className="space-y-2.5">
        {rows.map((row) => {
          const passes = row.deliveryDays <= maxDeliveryDays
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
                {row.deliveryDays} days
              </Badge>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

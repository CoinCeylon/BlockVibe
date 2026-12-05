import { AlertTriangle } from 'lucide-react'
import type { QuotationPricingSummary } from '../../../types/quotation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Card } from '../../ui'

export interface QuotationPriceSummaryProps {
  pricing: QuotationPricingSummary
  buyerMaxBudget: number
}

export function QuotationPriceSummary({
  pricing,
  buyerMaxBudget,
}: QuotationPriceSummaryProps) {
  const exceedsBudget = pricing.totalAmount > buyerMaxBudget

  return (
    <Card variant="muted" padding="md">
      <h3 className="text-sm font-semibold text-[#0F172A]">
        Quotation Pricing Summary
      </h3>

      <dl className="mt-3 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <dt className="text-[#64748B]">Items Subtotal</dt>
          <dd className="font-semibold text-[#0F172A]">
            {formatLkr(pricing.subtotal)}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[#64748B]">
            Taxes ({pricing.taxRatePercent}%)
          </dt>
          <dd className="font-semibold text-[#0F172A]">
            {formatLkr(pricing.taxAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between">
          <dt className="text-[#64748B]">Discount</dt>
          <dd className="font-semibold text-[#059669]">
            - {formatLkr(pricing.discountAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-sm">
          <dt className="font-bold text-[#0F172A]">Final Quotation Total</dt>
          <dd className="font-bold text-[#0F172A]">
            {formatLkr(pricing.totalAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between text-[11px] text-[#64748B]">
          <dt>Buyer Maximum Budget</dt>
          <dd>{formatLkr(buyerMaxBudget)}</dd>
        </div>
      </dl>

      {exceedsBudget && (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <span>
            Warning: Your quotation total ({formatLkr(pricing.totalAmount)})
            exceeds the buyer&apos;s maximum budget ({formatLkr(buyerMaxBudget)}
            ). Submission is permitted if tender rules allow it, but over-budget
            bids may be disqualified during evaluation.
          </span>
        </div>
      )}
    </Card>
  )
}

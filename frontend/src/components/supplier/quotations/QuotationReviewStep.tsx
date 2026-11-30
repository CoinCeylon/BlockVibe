import { CheckCircle2, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierQuotationDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import type {
  QuotationFormValues,
  QuotationRecord,
} from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import {
  calculateItemSubtotal,
  calculateQuotationPricing,
} from '../../../utils/quotationCalculations'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'

export interface QuotationReviewStepProps {
  values: QuotationFormValues
  tender: Tender
  savedRecord: QuotationRecord | null
}

export function QuotationReviewStep({
  values,
  tender,
  savedRecord,
}: QuotationReviewStepProps) {
  if (savedRecord) {
    const isSubmitted = savedRecord.status !== 'Draft'

    return (
      <div className="space-y-5 py-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>

        <div>
          <Badge variant="emerald" size="md" dot>
            {isSubmitted
              ? 'Quotation Submitted (Demo Mode)'
              : 'Quotation Draft Saved'}
          </Badge>
          <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
            {savedRecord.tenderTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Quotation Ref:{' '}
            <span className="font-mono font-semibold text-[#0F172A]">
              {savedRecord.quotationReference}
            </span>{' '}
            · Total:{' '}
            <span className="font-semibold text-[#059669]">
              {formatLkr(savedRecord.pricing.totalAmount)}
            </span>
          </p>
          {isSubmitted && (
            <p className="mt-1 text-xs text-[#64748B]">
              Buyer-facing anonymous reference:{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {savedRecord.submissionReference}
              </span>
            </p>
          )}
        </div>

        <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#64748B]">
          {isSubmitted
            ? 'Your quotation is now stored in the shared demo store and reflected in the buyer quotation counter. Hiding quotation details before the deadline is a simulated UI presentation; real cryptographic confidentiality requires backend and Midnight integration.'
            : 'Your draft is saved for your supplier account and is not visible to the buyer until submitted.'}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to={getSupplierQuotationDetailsRoute(savedRecord.id)}>
            <Button variant="primary" size="md">
              View Quotation Details
            </Button>
          </Link>
          <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
            <Button variant="outline" size="md">
              Go to My Quotations
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  const pricing = calculateQuotationPricing(
    values.items,
    Number(values.taxRatePercent) || 0,
    Number(values.discountAmount) || 0,
  )

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 6: Review &amp; Submit
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Verify all pricing, delivery, document metadata and eligibility
          declarations before submitting for {tender.reference}.
        </p>
      </div>

      {/* Supplier Info */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Supplier Information
        </h3>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Organization</dt>
            <dd className="font-semibold text-[#0F172A]">
              {values.supplierInfo.organizationName} (
              {values.supplierInfo.registrationNumber})
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Contact</dt>
            <dd className="font-semibold text-[#0F172A]">
              {values.supplierInfo.contactPerson} ·{' '}
              {values.supplierInfo.contactEmail}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Offered Items & Pricing */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Offered Products &amp; Pricing Breakdown
        </h3>
        <ul className="mt-3 space-y-2">
          {values.items.map((item) => (
            <li
              key={item.tenderItemId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs"
            >
              <div>
                <p className="font-semibold text-[#0F172A]">
                  {item.offeredProduct} ({item.brand} {item.model})
                </p>
                <p className="text-[#64748B]">
                  {item.quantity} {item.unit} × {formatLkr(item.unitPrice)} ·
                  Warranty: {item.warrantyPeriod}
                </p>
              </div>
              <span className="font-semibold text-[#0F172A]">
                {formatLkr(calculateItemSubtotal(item))}
              </span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-sm">
          <span className="font-semibold text-[#0F172A]">
            Final Quotation Total
          </span>
          <span className="font-bold text-[#059669]">
            {formatLkr(pricing.totalAmount)}
          </span>
        </div>
      </Card>

      {/* Delivery, Documents & Eligibility */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Delivery, Documents &amp; Declarations
        </h3>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Delivery &amp; Warranty</dt>
            <dd className="font-semibold text-[#0F172A]">
              {values.deliveryTerms.deliveryDays} days (
              {formatDateShort(values.deliveryTerms.proposedDeliveryDate)}) ·{' '}
              {values.deliveryTerms.warrantyDetails}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Supporting Documents Selected</dt>
            <dd className="font-semibold text-[#0F172A]">
              {values.documents.length} file
              {values.documents.length === 1 ? '' : 's'} (session metadata)
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">Eligibility Declaration Status</dt>
            <dd className="font-semibold text-[#0F172A]">
              {values.eligibilityDeclarations.declarationStatus} (Self-declared
              only; pending Phase 7 Midnight ZK verification)
            </dd>
          </div>
        </dl>
      </Card>

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Submitted quotations cannot be edited in this initial demo workflow
          (you may withdraw before the submission deadline if needed).
        </span>
      </div>
    </div>
  )
}

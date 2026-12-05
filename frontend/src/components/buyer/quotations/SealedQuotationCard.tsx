import { Lock, ShieldCheck } from 'lucide-react'
import type { QuotationRecord } from '../../../types/quotation'
import { formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Card } from '../../ui'
import { QuotationStatusBadge } from './QuotationStatusBadge'

export interface SealedQuotationCardProps {
  quotation: QuotationRecord
}

export function SealedQuotationCard({ quotation }: SealedQuotationCardProps) {
  return (
    <Card variant="default" padding="lg">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <span className="font-mono text-xs font-semibold text-[#059669]">
            {quotation.submissionReference}
          </span>
          <h2 className="mt-1 text-lg font-bold text-[#0F172A]">
            {quotation.anonymousLabel}
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Tender {quotation.tenderReference} · {quotation.tenderTitle}
          </p>
        </div>
        <QuotationStatusBadge status={quotation.status} />
      </div>

      <dl className="mt-5 grid gap-4 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-[#64748B]">Submitted At</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {formatDateTime(quotation.submittedAt)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Tender Submission Deadline</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {formatDateTime(quotation.tenderDeadline)}
          </dd>
        </div>
        <div>
          <dt className="text-[#64748B]">Verification Status</dt>
          <dd className="mt-0.5 font-semibold text-[#0F172A]">
            {quotation.verificationStatus}
          </dd>
        </div>
      </dl>

      {quotation.isSealedPreDeadline ? (
        <div className="mt-6 rounded-2xl border border-slate-800 bg-[#0F172A] p-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-[#10B981]">
                <Lock className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm font-semibold">
                  Quotation Contents Sealed Before Submission Deadline
                </h3>
                <p className="text-xs text-slate-400">
                  Pricing, attached quotation documents and supplier identity
                  are withheld in the buyer UI.
                </p>
              </div>
            </div>
            <Badge variant="darkSurface" size="sm">
              Pre-Deadline UI Presentation
            </Badge>
          </div>

          <p className="mt-4 border-t border-slate-800 pt-3.5 text-xs leading-relaxed text-slate-300">
            Architecture Notice: Hiding confidential values in the React
            interface demonstrates intended pre-deadline workflow behaviour
            only. Actual cryptographic access control, sealed-bid encryption and
            eligibility verification require backend services and Midnight
            integration in later phases.
          </p>
        </div>
      ) : quotation.authorizedPostDeadlineSummary ? (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-5 w-5 text-[#059669]"
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Authorized Post-Deadline Review (Demo Data)
              </h3>
            </div>
            <Badge variant="emerald" size="sm">
              Deadline Passed
            </Badge>
          </div>

          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[#64748B]">Demo Supplier Alias</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {quotation.authorizedPostDeadlineSummary.authorizedDemoSupplierAlias}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Indicative Total</dt>
              <dd className="mt-0.5 font-bold text-[#059669]">
                {formatLkr(
                  quotation.authorizedPostDeadlineSummary.indicativeTotalLkr,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivery / Warranty</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {quotation.authorizedPostDeadlineSummary.proposedDeliveryDays} days ·{' '}
                {quotation.authorizedPostDeadlineSummary.proposedWarrantyYears} yrs
              </dd>
            </div>
          </dl>

          <p className="mt-3 text-xs text-[#64748B]">
            {quotation.authorizedPostDeadlineSummary.summaryNote}
          </p>
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
          No reviewable post-deadline package is available for this submission
          record (status: {quotation.status}).
        </div>
      )}
    </Card>
  )
}

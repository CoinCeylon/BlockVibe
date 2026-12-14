import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSupplierEditQuotationRoute } from '../../../constants/routes'
import type {
  QuotationExtractionAttempt,
  QuotationExtractionResult,
  QuotationExtractionStatus,
} from '../../../types/quotation'
import {
  MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT,
  type DocumentExtractionEligibility,
} from '../../../utils/quotationExtraction'
import {
  formatNullableDateOnly,
  formatNullableDeliveryDays,
  formatNullableIsoTimestamp,
  formatNullableMinorLkr,
  formatNullableText,
} from '../../../utils/quotationMappers'
import { Badge, Button, Spinner } from '../../ui'

export interface DocumentExtractionSectionProps {
  quotationId: string
  attempts: QuotationExtractionAttempt[]
  isLoadingHistory: boolean
  loadError: string | null
  isExtractingThisDoc: boolean
  anyExtractionInFlight: boolean
  extractError: string | null
  eligibility: DocumentExtractionEligibility
  canEditDraftInParent?: boolean
  onTriggerExtraction: () => void
  onRefreshHistory: () => void
  onApplyToEditForm?: (result: QuotationExtractionResult) => void
}

const EXTRACTION_STATUS_BADGE: Record<
  QuotationExtractionStatus,
  { label: string; variant: 'amber' | 'emerald' | 'red' | 'blue' }
> = {
  processing: { label: 'Processing', variant: 'blue' },
  extracted: { label: 'Extracted', variant: 'emerald' },
  needs_review: { label: 'Needs Review', variant: 'amber' },
  failed: { label: 'Failed', variant: 'red' },
}

export function DocumentExtractionSection({
  quotationId,
  attempts,
  isLoadingHistory,
  loadError,
  isExtractingThisDoc,
  anyExtractionInFlight,
  extractError,
  eligibility,
  canEditDraftInParent = false,
  onTriggerExtraction,
  onRefreshHistory,
  onApplyToEditForm,
}: DocumentExtractionSectionProps) {
  const latestAttempt = attempts[0] ?? null
  const olderAttempts = attempts.slice(1)

  const buttonLabel = isExtractingThisDoc
    ? 'Running AI Extraction...'
    : eligibility.isRetryAfterFailure
      ? 'Retry AI Extraction'
      : 'Extract with AI'

  return (
    <div className="mt-3 border-t border-[#E2E8F0] pt-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-[#0F172A]">
            AI Extraction History
          </span>
          <Badge variant="neutral" size="sm">
            Attempts: {attempts.length}/{MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT}
          </Badge>
          {latestAttempt && (
            <Badge
              variant={
                EXTRACTION_STATUS_BADGE[latestAttempt.extractionStatus].variant
              }
              size="sm"
            >
              {EXTRACTION_STATUS_BADGE[latestAttempt.extractionStatus].label}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isLoadingHistory || isExtractingThisDoc}
            onClick={onRefreshHistory}
            leftIcon={<RefreshCw className="h-3 w-3" aria-hidden="true" />}
          >
            Refresh History
          </Button>
          <Button
            type="button"
            variant={eligibility.canExtract ? 'secondary' : 'outline'}
            size="sm"
            isLoading={isExtractingThisDoc}
            disabled={!eligibility.canExtract || anyExtractionInFlight}
            title={eligibility.reason ?? undefined}
            onClick={onTriggerExtraction}
            leftIcon={<Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {buttonLabel}
          </Button>
        </div>
      </div>

      {!eligibility.canExtract && eligibility.reason && (
        <p className="mt-2 text-[11px] text-[#64748B]">{eligibility.reason}</p>
      )}

      {isExtractingThisDoc && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-[11px] text-blue-900">
          <Spinner size="sm" label="AI extraction processing" />
          <span>
            Running backend-proxied AI extraction. Large PDFs can take up to 120 seconds.
          </span>
        </div>
      )}

      {extractError && (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{extractError}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>History unavailable: {loadError}</span>
        </div>
      )}

      {isLoadingHistory && attempts.length === 0 ? (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-[#64748B]">
          <Spinner size="sm" label="Loading extraction history" />
          <span>Loading extraction attempts...</span>
        </div>
      ) : !latestAttempt ? (
        <p className="mt-2 text-[11px] text-[#64748B]">
          No AI extraction attempts recorded for this PDF yet.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {/* Latest Extraction Attempt */}
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    EXTRACTION_STATUS_BADGE[latestAttempt.extractionStatus]
                      .variant
                  }
                  size="sm"
                >
                  {EXTRACTION_STATUS_BADGE[latestAttempt.extractionStatus].label}
                </Badge>
                <Badge variant="neutral" size="sm">
                  Review: {latestAttempt.reviewStatus}
                </Badge>
                {latestAttempt.processingTimeMs !== null && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B]">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {latestAttempt.processingTimeMs} ms
                  </span>
                )}
                {latestAttempt.result?.extractionConfidence !== null &&
                  latestAttempt.result?.extractionConfidence !== undefined && (
                    <Badge variant="blue" size="sm">
                      Confidence:{' '}
                      {Math.round(
                        latestAttempt.result.extractionConfidence * 100,
                      )}
                      %
                    </Badge>
                  )}
              </div>
              <span className="text-[11px] text-[#64748B]">
                {latestAttempt.completedAt
                  ? `Completed ${formatNullableIsoTimestamp(latestAttempt.completedAt)}`
                  : 'In progress'}
              </span>
            </div>

            {latestAttempt.extractionStatus === 'processing' && (
              <p className="mt-2 text-[11px] text-blue-800">
                Extraction is currently in progress. Results are unavailable until processing completes.
              </p>
            )}

            {latestAttempt.extractionStatus === 'failed' && (
              <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                Extraction attempt failed
                {latestAttempt.errorCode ? (
                  <>
                    {' '}
                    (Error code:{' '}
                    <span className="font-mono font-semibold">
                      {latestAttempt.errorCode}
                    </span>
                    )
                  </>
                ) : null}
                .
                {eligibility.remainingAttempts > 0
                  ? ` You may retry (${eligibility.remainingAttempts} attempt(s) remaining).`
                  : ' Maximum attempts reached for this document.'}
              </div>
            )}

            {latestAttempt.result && (
              <div className="mt-3 space-y-3">
                {latestAttempt.result.validationWarnings.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[11px] text-amber-900">
                    <p className="flex items-center gap-1.5 font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Validation Warnings (
                      {latestAttempt.result.validationWarnings.length})
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {latestAttempt.result.validationWarnings.map((warn, i) => (
                        <li key={`${warn.field}-${warn.code}-${i}`}>
                          • <span className="font-mono font-semibold">{warn.field}</span>{' '}
                          [{warn.code}]: {warn.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {latestAttempt.result.missingFields.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold text-[#0F172A]">
                      Missing / Unpopulated Fields
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {latestAttempt.result.missingFields.map((field) => (
                        <Badge key={field} variant="neutral" size="sm">
                          {field}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                <dl className="grid gap-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] sm:grid-cols-3">
                  <div>
                    <dt className="text-[#64748B]">Supplier Name</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableText(latestAttempt.result.supplierName)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Quotation Ref</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableText(
                        latestAttempt.result.quotationReference,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Quotation Date</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDateOnly(
                        latestAttempt.result.quotationDate,
                        'Not provided',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Subtotal</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableMinorLkr(
                        latestAttempt.result.subtotalMinor,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Tax / Discount</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableMinorLkr(latestAttempt.result.taxMinor)} /{' '}
                      {formatNullableMinorLkr(
                        latestAttempt.result.discountMinor,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Total Quoted</dt>
                    <dd className="font-bold text-[#0F172A]">
                      {formatNullableMinorLkr(
                        latestAttempt.result.totalPriceMinor,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Delivery Duration</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDeliveryDays(
                        latestAttempt.result.deliveryDays,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Valid Until</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDateOnly(
                        latestAttempt.result.validUntil,
                        'Not provided',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Payment Terms</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableText(latestAttempt.result.paymentTerms)}
                    </dd>
                  </div>
                </dl>

                {latestAttempt.result.items &&
                  latestAttempt.result.items.length > 0 && (
                    <div>
                      <p className="text-[11px] font-semibold text-[#0F172A]">
                        Extracted Line Items ({latestAttempt.result.items.length})
                      </p>
                      <ul className="mt-1.5 space-y-1.5">
                        {latestAttempt.result.items.map((item, idx) => (
                          <li
                            key={`${item.description ?? 'item'}-${idx}`}
                            className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#0F172A]">
                                {item.description ?? `Extracted Item #${idx + 1}`}
                                {item.brand || item.model
                                  ? ` (${[item.brand, item.model].filter(Boolean).join(' ')})`
                                  : ''}
                              </span>
                              <span className="font-bold text-[#0F172A]">
                                {formatNullableMinorLkr(item.lineTotalMinor)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[#64748B]">
                              Qty: {item.quantity ?? 'Not provided'} · Unit Price:{' '}
                              {formatNullableMinorLkr(item.unitPriceMinor)} · Warranty:{' '}
                              {item.warrantyMonths !== null
                                ? `${item.warrantyMonths} months`
                                : 'Not provided'}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                  <span className="flex items-center gap-1.5 text-[11px] text-emerald-900">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    AI results are stored separately and never modify or submit your quotation automatically.
                  </span>
                  {onApplyToEditForm ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!canEditDraftInParent}
                      onClick={() => onApplyToEditForm(latestAttempt.result!)}
                    >
                      Apply to Draft Form for Review
                    </Button>
                  ) : (
                    canEditDraftInParent && (
                      <Link to={getSupplierEditQuotationRoute(quotationId)}>
                        <Button type="button" variant="primary" size="sm">
                          Review in Draft Editor
                        </Button>
                      </Link>
                    )
                  )}
                </div>
              </div>
            )}
          </div>

          {olderAttempts.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#64748B]">
                Prior Attempts ({olderAttempts.length})
              </p>
              <ul className="space-y-1">
                {olderAttempts.map((attempt) => (
                  <li
                    key={attempt.extractionId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-[11px] text-[#64748B]"
                  >
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          EXTRACTION_STATUS_BADGE[attempt.extractionStatus]
                            .variant
                        }
                        size="sm"
                      >
                        {EXTRACTION_STATUS_BADGE[attempt.extractionStatus].label}
                      </Badge>
                      {attempt.errorCode && (
                        <span className="font-mono text-red-700">
                          {attempt.errorCode}
                        </span>
                      )}
                    </div>
                    <span>
                      {attempt.completedAt
                        ? formatNullableIsoTimestamp(attempt.completedAt)
                        : 'Incomplete'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../../hooks/useAuth'
import { useQuotationConfirmation } from '../../../hooks/useQuotationConfirmation'
import type {
  QuotationBackendDocumentRecord,
  QuotationConfirmationResult,
  QuotationExtractionAttempt,
  QuotationRecord,
} from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import {
  CONFIRMED_AWAITING_SUBMISSION_LABEL,
  getQuotationConfirmationEligibility,
  isQuotationConfirmedAwaitingSubmission,
} from '../../../utils/quotationConfirmation'
import { formatNullableIsoTimestamp } from '../../../utils/quotationMappers'
import { Badge, Button, Card, CardHeader, CardTitle } from '../../ui'

export interface IntegrationQuotationConfirmationPanelProps {
  quotation: QuotationRecord
  linkedTender: Tender | null
  documents: QuotationBackendDocumentRecord[]
  attemptsByDocId: Record<string, QuotationExtractionAttempt[]>
  hasUnsavedEdits?: boolean
  onConfirmed?: (result: QuotationConfirmationResult) => void
  onQuotationRefreshedAfterConflict?: (latest: QuotationRecord) => void
}

export function IntegrationQuotationConfirmationPanel({
  quotation,
  linkedTender,
  documents,
  attemptsByDocId,
  hasUnsavedEdits = false,
  onConfirmed,
  onQuotationRefreshedAfterConflict,
}: IntegrationQuotationConfirmationPanelProps) {
  const { user, activeOrganization } = useAuth()
  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const {
    acknowledged,
    setAcknowledged,
    isConfirming,
    confirmError,
    confirmationResult,
    conflictState,
    clearConflict,
    confirmQuotation,
  } = useQuotationConfirmation(quotation, linkedTender, {
    hasUnsavedEdits,
    onConfirmed,
    onQuotationRefreshedAfterConflict,
  })

  const [selectedDocIdOverride, setSelectedDocIdOverride] = useState<string>('')

  const isConfirmed =
    isQuotationConfirmedAwaitingSubmission(quotation) ||
    Boolean(confirmationResult?.isConfirmed)

  const eligiblePairs = documents
    .map((doc) => {
      const eligibleExtraction =
        (attemptsByDocId[doc.id] ?? []).find(
          (a) =>
            (a.extractionStatus === 'extracted' ||
              a.extractionStatus === 'needs_review') &&
            Boolean(a.result),
        ) ?? null
      return { doc, eligibleExtraction }
    })
    .filter((pair) => Boolean(pair.doc))

  const selectedPair =
    eligiblePairs.find((p) => p.doc.id === selectedDocIdOverride) ??
    eligiblePairs.find((p) => Boolean(p.eligibleExtraction)) ??
    eligiblePairs[0] ??
    null

  const selectedDocument = selectedPair?.doc ?? null
  const selectedExtraction = selectedPair?.eligibleExtraction ?? null

  const eligibility = getQuotationConfirmationEligibility({
    quotation,
    linkedTender,
    selectedDocument,
    selectedExtraction,
    acknowledged,
    hasUnsavedEdits,
    activeRole,
    activeOrganizationId: activeOrgId,
  })

  return (
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <CardHeader className="mb-0">
            <CardTitle>Supplier Review &amp; Quotation Confirmation</CardTitle>
          </CardHeader>
        </div>

        <Badge variant={isConfirmed ? 'blue' : 'neutral'} size="sm">
          {isConfirmed ? CONFIRMED_AWAITING_SUBMISSION_LABEL : 'Unconfirmed Draft'}
        </Badge>
      </div>

      {isConfirmed ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                {CONFIRMED_AWAITING_SUBMISSION_LABEL}
              </p>
              <p>
                This quotation draft has been explicitly confirmed by the supplier and locked against further edits, PDF uploads, or AI extraction. Final bid submission and blockchain commitment remain disabled pending backend submission support.
              </p>
            </div>
          </div>

          <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-3">
            <div>
              <dt className="text-[#64748B]">Confirmed By</dt>
              <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                {confirmationResult?.confirmedBy ?? quotation.confirmedBy ?? 'Recorded'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Confirmed At</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {confirmationResult?.confirmedAt
                  ? formatNullableIsoTimestamp(confirmationResult.confirmedAt)
                  : 'Recorded on server'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Status</dt>
              <dd className="mt-0.5 font-semibold text-[#2563EB]">
                {CONFIRMED_AWAITING_SUBMISSION_LABEL}
              </dd>
            </div>
          </dl>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled
              title="Bid commitment generation and final sealed bid submission await future backend integration."
            >
              Submit Sealed Bid (Pending API)
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-[#64748B]">
            Confirming links your saved quotation values to an extracted PDF via{' '}
            <span className="font-mono">
              POST /api/v1/quotations/{quotation.id}/confirm
            </span>
            . Confirmation locks further edits, PDF uploads, and AI extractions, marks the extraction as reviewed, and prepares the quotation while awaiting blockchain submission.
          </p>

          {conflictState && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">
                    {conflictState.kind === 'stale_revision'
                      ? 'Quotation Changed on Server — Latest Revision Loaded'
                      : 'Confirmation Blocked (HTTP 409 Conflict)'}
                  </p>
                  <p className="mt-0.5">{conflictState.message}</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearConflict}
              >
                Dismiss
              </Button>
            </div>
          )}

          {confirmError && !conflictState && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{confirmError}</span>
            </div>
          )}

          <div className="grid gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
            <div>
              <label
                htmlFor="confirm-doc-select"
                className="mb-1.5 block font-semibold text-[#0F172A]"
              >
                Verified Quotation PDF Document
              </label>
              <select
                id="confirm-doc-select"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#059669] focus:outline-none"
                value={selectedDocument?.id ?? ''}
                disabled={isConfirming || documents.length === 0}
                onChange={(e) => setSelectedDocIdOverride(e.target.value)}
              >
                {documents.length === 0 ? (
                  <option value="">No uploaded PDF documents available</option>
                ) : (
                  documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.originalFilename}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <p className="mb-1.5 font-semibold text-[#0F172A]">
                Selected AI Extraction Record
              </p>
              {selectedExtraction ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
                  <p className="font-semibold text-[#0F172A]">
                    Status: {selectedExtraction.extractionStatus} · Review:{' '}
                    {selectedExtraction.reviewStatus}
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#64748B] truncate">
                    ID: {selectedExtraction.extractionId}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white px-3 py-2 text-[#64748B]">
                  No completed (&ldquo;extracted&rdquo; or &ldquo;needs_review&rdquo;) extraction for the selected document.
                </div>
              )}
            </div>
          </div>

          {eligibility.blockers.filter(
            (b) => !b.includes('acknowledgement checkbox'),
          ).length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <p className="font-semibold">
                Requirements Before Confirmation:
              </p>
              <ul className="mt-1.5 space-y-1">
                {eligibility.blockers
                  .filter((b) => !b.includes('acknowledgement checkbox'))
                  .map((blocker) => (
                    <li key={blocker}>• {blocker}</li>
                  ))}
              </ul>
            </div>
          )}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs text-[#0F172A]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
              checked={acknowledged}
              disabled={isConfirming}
              onChange={(e) => setAcknowledged(e.target.checked)}
            />
            <span>
              I acknowledge that I have reviewed the extracted AI output alongside all saved quotation fields, line items, pricing totals, and dates, and confirm this quotation is accurate for submission preparation.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled
              title="Bid commitment generation and final sealed bid submission await future backend integration."
            >
              Submit Sealed Bid (Pending API)
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={isConfirming}
              disabled={!eligibility.confirmable || isConfirming || Boolean(conflictState)}
              onClick={() =>
                void confirmQuotation(selectedDocument, selectedExtraction)
              }
              leftIcon={<CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
            >
              Confirm Quotation
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

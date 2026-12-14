import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useQuotationSubmission } from '../../../hooks/useQuotationSubmission'
import type {
  QuotationBidSubmissionState,
  QuotationBidSubmissionStatus,
  QuotationRecord,
} from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import { formatNullableIsoTimestamp } from '../../../utils/quotationMappers'
import {
  isSafeHttpUrl,
  isValidCardanoTxHash,
} from '../../../utils/quotationSubmission'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface IntegrationQuotationSubmissionPanelProps {
  quotation: QuotationRecord
  linkedTender: Tender | null
  onAccepted?: (result: QuotationBidSubmissionStatus) => Promise<void> | void
  onAfterStatusRefresh?: () => Promise<void> | void
}

const SUBMISSION_STATE_META: Record<
  QuotationBidSubmissionState,
  {
    label: string
    variant: 'neutral' | 'amber' | 'red' | 'emerald' | 'blue'
    description: string
  }
> = {
  NOT_STARTED: {
    label: 'Not Started',
    variant: 'neutral',
    description:
      'No sealed bid submission transaction has started yet. Confirmed quotations for eligible open tenders may initiate submission.',
  },
  PENDING: {
    label: 'Pending Confirmation',
    variant: 'amber',
    description:
      'Bid submission has been initiated and is awaiting Cardano transaction confirmation.',
  },
  RECONCILIATION_REQUIRED: {
    label: 'Reconciliation Required',
    variant: 'red',
    description:
      'Previous submission attempt outcome requires backend reconciliation. Refresh status before resuming.',
  },
  ACCEPTED: {
    label: 'Accepted',
    variant: 'emerald',
    description:
      'Sealed bid commitment was accepted and anchored on Cardano.',
  },
  EXPIRED: {
    label: 'Expired',
    variant: 'red',
    description:
      'Tender submission deadline elapsed before bid acceptance completed.',
  },
  INCONSISTENT: {
    label: 'Inconsistent State',
    variant: 'red',
    description:
      'Submission records require backend inspection before proceeding.',
  },
}

export function IntegrationQuotationSubmissionPanel({
  quotation,
  linkedTender,
  onAccepted,
  onAfterStatusRefresh,
}: IntegrationQuotationSubmissionPanelProps) {
  const {
    isEndpointEnabled,
    submissionStatus,
    eligibility,
    isLoading,
    loadError,
    isSubmitting,
    submitError,
    submitNotice,
    reload,
    submitBid,
  } = useQuotationSubmission(quotation, linkedTender, {
    onAccepted,
    onAfterStatusRefresh,
  })

  const stateMeta = submissionStatus
    ? SUBMISSION_STATE_META[submissionStatus.submissionState]
    : null
  const hasValidTx = submissionStatus
    ? isValidCardanoTxHash(submissionStatus.cardanoTxId)
    : false
  const hasSafeExplorer = submissionStatus
    ? isSafeHttpUrl(submissionStatus.explorerUrl)
    : false
  const isAccepted = submissionStatus?.submissionState === 'ACCEPTED'

  return (
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <CardHeader className="mb-0">
            <CardTitle>Sealed Bid Submission &amp; Cardano Anchor</CardTitle>
          </CardHeader>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isEndpointEnabled ? (
            <Badge variant="blue" size="sm">
              Contract Confirmed · Flag Disabled
            </Badge>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoading || isSubmitting}
              onClick={() => void reload()}
              leftIcon={
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              }
            >
              Refresh Status
            </Button>
          )}
        </div>
      </div>

      {!isEndpointEnabled ? (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Bid Submission Contract Confirmed (Disabled Until Coordinated Session)
              </p>
              <p>
                Confirmed endpoints{' '}
                <span className="font-mono">
                  POST /quotations/{quotation.id}/submit
                </span>{' '}
                and{' '}
                <span className="font-mono">
                  GET /quotations/{quotation.id}/submission
                </span>{' '}
                remain gated behind{' '}
                <span className="font-mono">VITE_ENABLE_BID_SUBMISSION=false</span>{' '}
                until the coordinated backend/blockchain integration session.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled
              title={
                eligibility.reason ??
                'Bid submission contract is confirmed and gated behind VITE_ENABLE_BID_SUBMISSION=false until the coordinated session.'
              }
              leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
            >
              Submit Bid (Flag Disabled)
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {isSubmitting && (
            <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
              <Spinner size="sm" label="Submitting sealed bid" />
              <span>
                Submitting sealed bid commitment and checking Cardano settlement via{' '}
                <span className="font-mono">
                  POST /quotations/{quotation.id}/submit
                </span>
                ... Do not close this page or resubmit.
              </span>
            </div>
          )}

          {submitNotice &&
            !(
              submitNotice.type === 'success' &&
              submissionStatus?.submissionState !== 'ACCEPTED'
            ) && (
              <div
                role={submitNotice.type === 'success' ? 'status' : 'alert'}
                className={
                  submitNotice.type === 'success'
                    ? 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900'
                    : 'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900'
                }
              >
                {submitNotice.type === 'success' ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                    aria-hidden="true"
                  />
                )}
                <span>{submitNotice.message}</span>
              </div>
            )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center gap-2.5 py-4 text-xs text-[#64748B]">
              <Spinner size="sm" label="Loading submission status" />
              <span>
                Retrieving submission state from{' '}
                <span className="font-mono">
                  GET /quotations/{quotation.id}/submission
                </span>
                ...
              </span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Submission status unavailable: {loadError}</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void reload()}
              >
                Retry Status Check
              </Button>
            </div>
          ) : !submissionStatus || !stateMeta ? (
            <p className="text-xs text-[#64748B]">
              Submission status has not been loaded for this quotation.
            </p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={stateMeta.variant} size="md">
                  {stateMeta.label}
                </Badge>
                <Badge variant="neutral" size="sm">
                  State: {submissionStatus.submissionState}
                </Badge>
                <Badge variant="neutral" size="sm">
                  Quotation Status: {submissionStatus.status}
                </Badge>
                {submissionStatus.submissionSequence !== null && (
                  <Badge variant="blue" size="sm">
                    Sequence #{submissionStatus.submissionSequence}
                  </Badge>
                )}
              </div>

              <p className="text-xs text-[#64748B]">{stateMeta.description}</p>

              {submissionStatus.submissionState === 'RECONCILIATION_REQUIRED' && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <p className="font-semibold">
                        Explicit Recovery Required (RECONCILIATION_REQUIRED)
                      </p>
                      <p>
                        A prior bid submission transaction outcome could not be finalized automatically. Refresh status or trigger explicit user-initiated recovery against the exact server revision ({submissionStatus.quotationUpdatedAt}).
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-[#64748B]">Confirmation Gate</dt>
                  <dd className="mt-0.5 font-semibold text-[#0F172A]">
                    {submissionStatus.isConfirmed ? 'Confirmed' : 'Not Confirmed'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Submission Window</dt>
                  <dd className="mt-0.5 font-semibold text-[#0F172A]">
                    {submissionStatus.deadlinePassed
                      ? 'Deadline Passed'
                      : 'Within Deadline'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Submitted At</dt>
                  <dd className="mt-0.5 font-semibold text-[#0F172A]">
                    {formatNullableIsoTimestamp(
                      submissionStatus.submittedAt,
                      'Not accepted',
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Submission Sequence</dt>
                  <dd className="mt-0.5 font-semibold text-[#0F172A]">
                    {submissionStatus.submissionSequence !== null
                      ? String(submissionStatus.submissionSequence)
                      : 'Not assigned'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Cardano Confirmations</dt>
                  <dd className="mt-0.5 font-semibold text-[#0F172A]">
                    {submissionStatus.confirmations !== null
                      ? String(submissionStatus.confirmations)
                      : 'Not recorded'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#64748B]">Quotation Revision (quotation_updated_at)</dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                    {submissionStatus.quotationUpdatedAt}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Quotation ID</dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                    {submissionStatus.quotationId}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#64748B]">Bid Commitment</dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                    {submissionStatus.bidCommitment ?? 'Not generated (Null)'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-[#64748B]">
                    Cardano Transaction ID
                  </dt>
                  <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
                    {submissionStatus.cardanoTxId
                      ? hasValidTx
                        ? submissionStatus.cardanoTxId
                        : 'Withheld (unrecognized tx hash format)'
                      : 'Not recorded'}
                  </dd>
                </div>
                {hasSafeExplorer && submissionStatus.explorerUrl && (
                  <div className="sm:col-span-2 flex items-end">
                    <a
                      href={submissionStatus.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#059669] hover:underline"
                    >
                      Open Blockchain Explorer
                      <ExternalLink
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </a>
                  </div>
                )}
              </dl>
            </div>
          )}

          {!isAccepted && !eligibility.canSubmit && eligibility.reason && (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#64748B]">
              {eligibility.reason}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
            <p className="text-[11px] text-[#64748B]">
              Endpoint:{' '}
              <span className="font-mono">
                POST /quotations/{quotation.id}/submit
              </span>{' '}
              (requires exact <span className="font-mono">expected_updated_at</span>;
              timeouts and conflicts refresh status via GET without auto-retrying POST).
            </p>
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              disabled={!eligibility.canSubmit || isSubmitting || isLoading}
              title={eligibility.reason ?? undefined}
              onClick={() => void submitBid()}
              leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
            >
              {isAccepted
                ? 'Bid Accepted'
                : eligibility.isRecoveryRequired
                  ? 'Recover & Reconcile Submission'
                  : eligibility.isResumableState
                    ? 'Resume Bid Submission'
                    : 'Submit Bid'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}

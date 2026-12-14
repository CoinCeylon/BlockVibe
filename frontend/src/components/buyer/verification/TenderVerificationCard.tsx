import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from 'lucide-react'
import type { Tender } from '../../../types/tender'
import type {
  BackendTenderVerificationStatus,
  TenderMidnightVerificationSummary,
} from '../../../types/verification'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface TenderVerificationCardProps {
  tender: Tender | null
  summary: TenderMidnightVerificationSummary | null
  expectedEvaluationId?: string | null
  expectedFrozenBidSet?: string | null
  isIntegrationMode: boolean
  isEndpointEnabled: boolean
  isLoadingStatus: boolean
  isRunningVerification: boolean
  statusError: string | null
  actionError: string | null
  notice: { type: 'success' | 'warning'; message: string } | null
  onRefreshStatus: () => void
  onTriggerVerification: (expected: {
    expectedEvaluationId: string
    expectedFrozenBidSet: string
  }) => void
  onSimulateDemoStep?: (status: BackendTenderVerificationStatus) => void
}

const VERIFICATION_STATUS_META: Record<
  BackendTenderVerificationStatus,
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
      'Tender-level Midnight proof verification has not been initiated yet. Requires evaluation_id and frozen_bid_set.',
  },
  PENDING: {
    label: 'Verification Pending',
    variant: 'amber',
    description:
      'Midnight verification job is queued or running. Refresh status rather than submitting duplicate POST /verification requests.',
  },
  GENERATED: {
    label: 'Proof Generated (Not Verified)',
    variant: 'blue',
    description:
      'Zero-knowledge proof reached GENERATED state, but network/verifier confirmation has NOT completed. GENERATED must not be treated as VERIFIED.',
  },
  VERIFIED: {
    label: 'Verified',
    variant: 'emerald',
    description:
      'The verification record reports VERIFIED. Genuine Midnight status requires consistent backend proof evidence; Demo simulation is not genuine proof.',
  },
  FAILED: {
    label: 'Verification Failed',
    variant: 'red',
    description:
      'Verification failed. Refresh status and request backend review; do not retry proof generation.',
  },
  NOT_APPLICABLE: {
    label: 'Not Applicable',
    variant: 'neutral',
    description:
      'Midnight winner verification is marked NOT_APPLICABLE for this tender outcome.',
  },
}

const PROGRESS_STEPS: Array<{
  key: 'NOT_STARTED' | 'PENDING' | 'GENERATED' | 'VERIFIED'
  label: string
}> = [
  { key: 'NOT_STARTED', label: '1. Prepared' },
  { key: 'PENDING', label: '2. Proving / Pending' },
  { key: 'GENERATED', label: '3. Proof Generated' },
  { key: 'VERIFIED', label: '4. Verified' },
]

function getCompletedStepIndex(status: BackendTenderVerificationStatus): number {
  if (status === 'VERIFIED') return 3
  if (status === 'GENERATED') return 2
  if (status === 'PENDING') return 1
  if (status === 'NOT_STARTED') return 0
  return -1
}

export function TenderVerificationCard({
  tender,
  summary,
  expectedEvaluationId,
  expectedFrozenBidSet,
  isIntegrationMode,
  isEndpointEnabled,
  isLoadingStatus,
  isRunningVerification,
  statusError,
  actionError,
  notice,
  onRefreshStatus,
  onTriggerVerification,
  onSimulateDemoStep,
}: TenderVerificationCardProps) {
  const status: BackendTenderVerificationStatus = summary?.status ?? 'NOT_STARTED'
  const meta = VERIFICATION_STATUS_META[status]

  const effectiveEvaluationId =
    summary?.evaluationId ?? expectedEvaluationId ?? null
  const effectiveFrozenSet =
    summary?.frozenBidSet ??
    expectedFrozenBidSet ??
    tender?.frozenBidSet ??
    null

  const canTriggerVerify =
    isIntegrationMode &&
    isEndpointEnabled &&
    Boolean(tender?.id) &&
    summary?.tenderId === tender?.id &&
    summary?.canVerify === true &&
    summary.verificationSource === 'MIDNIGHT' &&
    !summary.isSimulated &&
    !summary.hasCommitmentMismatch &&
    Boolean(expectedEvaluationId) &&
    Boolean(expectedFrozenBidSet) &&
    summary.evaluationId === expectedEvaluationId &&
    summary.frozenBidSet === expectedFrozenBidSet &&
    !statusError &&
    !isLoadingStatus &&
    !isRunningVerification &&
    (status === 'NOT_STARTED' || status === 'GENERATED')

  const isUnconfirmedVerified =
    isIntegrationMode &&
    status === 'VERIFIED' &&
    !summary?.isGenuineMidnightVerified
  const stepIndex = isUnconfirmedVerified ? -1 : getCompletedStepIndex(status)

  return (
    <Card variant="default" padding="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>
                Tender-Level Midnight Verification
              </CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                status === 'VERIFIED' && !summary?.isGenuineMidnightVerified
                  ? 'amber'
                  : meta.variant
              }
              size="md"
            >
              Verification: {isUnconfirmedVerified ? 'Reported VERIFIED (Review Required)' : status}
            </Badge>
            <Badge
              variant={
                summary?.selectionStatus === 'WINNER_SELECTED'
                  ? 'emerald'
                  : summary?.selectionStatus === 'NO_ELIGIBLE_BID'
                    ? 'red'
                    : 'neutral'
              }
              size="sm"
            >
              Selection: {(summary?.isGenuineMidnightVerified || !isIntegrationMode)
                ? summary?.rawSelectionStatus ?? 'Not Recorded'
                : 'Not Recorded'}
            </Badge>
            {isIntegrationMode ? (
              <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
                {isEndpointEnabled
                  ? 'Flag Enabled'
                  : 'Flag Disabled (VITE_ENABLE_MIDNIGHT_VERIFICATION=false)'}
              </Badge>
            ) : (
              <Badge variant="amber" size="sm">
                Demo Simulation (No Real Midnight Proof)
              </Badge>
            )}
            {isIntegrationMode && isEndpointEnabled && tender && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoadingStatus || isRunningVerification}
                onClick={onRefreshStatus}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Verification
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          {meta.description}
        </p>

        {/* Verification Progress Stepper */}
        <div className="grid gap-2 sm:grid-cols-4" aria-label="Midnight verification progress">
          {PROGRESS_STEPS.map((step, index) => {
            const reached = stepIndex >= index
            const isCurrent = stepIndex === index
            return (
              <div
                key={step.key}
                className={
                  reached
                    ? step.key === 'VERIFIED' && summary?.isGenuineMidnightVerified
                      ? 'rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900'
                      : isCurrent
                        ? 'rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900'
                        : 'rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#0F172A]'
                    : 'rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#64748B]'
                }
              >
                <div className="flex items-center gap-1.5">
                  {reached ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{step.label}{!isIntegrationMode ? ' (Demo)' : ''}</span>
                </div>
              </div>
            )
          })}
        </div>

        {isLoadingStatus && isIntegrationMode && isEndpointEnabled && tender && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading Midnight verification status" />
            <span>
              Retrieving verification record from{' '}
              <span className="font-mono">
                GET /tenders/{tender.id}/verification
              </span>
              ...
            </span>
          </div>
        )}

        {(status === 'PENDING' || isRunningVerification) && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Spinner size="sm" label="Processing Midnight verification" />
            <span>
              Verification job is running against{' '}
              <span className="font-mono">expected_evaluation_id</span> and{' '}
              <span className="font-mono">expected_frozen_bid_set</span>. Do not
              repeat POST requests.
            </span>
          </div>
        )}

        {status === 'GENERATED' && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Proof Generated Only (Not Verified):</strong> Status{' '}
              <span className="font-mono">GENERATED</span> indicates the proof
              artifact was produced, but it has not yet reached{' '}
              <span className="font-mono">VERIFIED</span> confirmation on the
              Midnight verifier. If the backend permits recovery, use Resume Midnight Verification to verify the existing proof, not generate another one.
            </span>
          </div>
        )}

        {isUnconfirmedVerified && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              The backend reported VERIFIED, but consistent proof evidence is
              unavailable. Refresh the evaluation and verification records or
              request backend review. Do not treat this as genuine verification.
            </span>
          </div>
        )}

        {summary?.isDemoAuthorized && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              <strong>DEMO Authorization Notice:</strong>{' '}
              <span className="font-mono">
                verification_source={summary.verificationSource ?? 'DEMO'}
              </span>{' '}
              represents a simulated/demo authorization only and{' '}
              <strong>must not</strong> be treated as genuine Midnight
              cryptographic proof verification.
            </span>
          </div>
        )}

        {summary?.hasCommitmentMismatch && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            <ShieldX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Commitment / Evaluation Mismatch Detected
              </p>
              <p className="mt-0.5">{summary.commitmentMismatchReason}</p>
            </div>
          </div>
        )}

        {statusError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusError}</span>
            </div>
            {isIntegrationMode && isEndpointEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshStatus}
              >
                Retry GET Status
              </Button>
            )}
          </div>
        )}

        {notice && (
          <div
            role={notice.type === 'success' ? 'status' : 'alert'}
            className={
              notice.type === 'success'
                ? 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900'
                : 'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900'
            }
          >
            {notice.type === 'success' ? (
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
            <span>{notice.message}</span>
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Verification Commitments, Proof References & Network Evidence */}
        <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Verification ID</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.verificationId ?? 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Evaluation ID</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {effectiveEvaluationId ?? 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Verification Source &amp; Circuit</dt>
            <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
              {summary?.verificationSource ?? 'Not recorded'} ·{' '}
              {summary?.circuitVersion ?? 'No circuit version'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Selection Status (Separate)</dt>
            <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
              {(summary?.isGenuineMidnightVerified || !isIntegrationMode)
                ? summary?.rawSelectionStatus ?? 'Not recorded (Null)'
                : 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">
              {isIntegrationMode ? 'Verified Winner Quotation ID' : 'Simulated Winner Quotation ID'}
            </dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {(summary?.isGenuineMidnightVerified || !isIntegrationMode)
                ? summary?.winnerQuotationId ?? 'None (Null)'
                : 'None (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Bid Count &amp; Network</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.bidCount !== null && summary?.bidCount !== undefined
                ? `${summary.bidCount} bid(s)`
                : 'Count Null'}{' '}
              · {summary?.network ?? 'Network Null'}
            </dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-[#64748B]">Proof Reference (proof_ref)</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.proofRef ?? 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Rule Commitment</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.ruleCommitment ?? tender?.ruleCommitment ?? 'Null'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Frozen Bid Set</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {effectiveFrozenSet ?? 'Null'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Eligibility Attestation Digest</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.eligibilityAttestationDigest ?? 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Midnight Transaction ID</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.midnightTxId ?? 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Generated Timestamp</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.generatedAt
                ? formatDateTime(summary.generatedAt)
                : 'Not generated (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Verified Timestamp</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.verifiedAt
                ? formatDateTime(summary.verifiedAt)
                : 'Not verified (Null)'}
            </dd>
          </div>
          {summary?.errorCode && (
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-red-700">Error Code</dt>
              <dd className="mt-0.5 font-mono font-semibold text-red-700">
                {summary.errorCode}
              </dd>
            </div>
          )}
        </dl>

        {isIntegrationMode && !canTriggerVerify && summary?.verificationBlockReason && (
          <p className="text-xs text-[#64748B]" role="status">
            {summary.verificationBlockReason}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {isIntegrationMode ? (
            <Button
              type="button"
              variant={canTriggerVerify ? 'primary' : 'outline'}
              size="sm"
              disabled={!canTriggerVerify}
              isLoading={isRunningVerification}
              onClick={() => {
                if (canTriggerVerify && expectedEvaluationId && expectedFrozenBidSet) {
                  onTriggerVerification({
                    expectedEvaluationId,
                    expectedFrozenBidSet,
                  })
                }
              }}
              leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isEndpointEnabled
                ? status === 'GENERATED'
                  ? 'Resume Midnight Verification'
                  : status === 'FAILED'
                    ? 'Backend Review Required'
                    : 'Run Midnight Verification'
                : 'Run Midnight Verification (Disabled: VITE_ENABLE_MIDNIGHT_VERIFICATION=false)'}
            </Button>
          ) : (
            onSimulateDemoStep && (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onSimulateDemoStep('GENERATED')}
                >
                  Demo: Simulate Proof Generated
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => onSimulateDemoStep('VERIFIED')}
                >
                  Demo: Simulate DEMO Verification
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onSimulateDemoStep('FAILED')}
                >
                  Demo: Simulate Failed
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onSimulateDemoStep('NOT_STARTED')}
                >
                  Reset
                </Button>
              </>
            )
          )}

          <Button type="button" variant="outline" size="sm" disabled>
            Contract Award (Separate DEMO Authorization)
          </Button>
          <Button type="button" variant="outline" size="sm" disabled>
            Cardano Escrow (Separate Contract Workflow)
          </Button>
        </div>
      </div>
    </Card>
  )
}

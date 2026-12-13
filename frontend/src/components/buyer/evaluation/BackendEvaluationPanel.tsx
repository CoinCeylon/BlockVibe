import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
} from 'lucide-react'
import type {
  BackendEvaluationStateSummary,
  BackendEvaluationStatus,
} from '../../../types/evaluation'
import type { Tender } from '../../../types/tender'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface BackendEvaluationPanelProps {
  tender: Tender | null
  summary: BackendEvaluationStateSummary | null
  midnightStatusLabel?: string | null
  frozenBidSetCommitment: string | null
  isEndpointEnabled: boolean
  isLoadingStatus: boolean
  isRunningEvaluation: boolean
  statusError: string | null
  actionError: string | null
  notice: { type: 'success' | 'warning'; message: string } | null
  onRefreshStatus: () => void
  onRunEvaluation: (expectedFrozenBidSet: string) => void
}

const EVALUATION_STATUS_META: Record<
  BackendEvaluationStatus,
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
      'Evaluation has not been executed yet. Requires a finalized frozen_bid_set commitment from tender closure.',
  },
  PENDING: {
    label: 'Evaluation Pending',
    variant: 'amber',
    description:
      'Backend evaluation is in progress. Refresh status rather than submitting duplicate POST /evaluate requests.',
  },
  COMPLETED: {
    label: 'Completed',
    variant: 'emerald',
    description:
      'Backend evaluation finished deterministically. Winner selection follows lowest eligible price and earliest submission_sequence.',
  },
  NO_ELIGIBLE_BID: {
    label: 'No Eligible Bid',
    variant: 'red',
    description:
      'All closed bids failed mandatory eligibility rules. No winner is selected and contract award is disabled.',
  },
  NO_BIDS: {
    label: 'No Bids',
    variant: 'amber',
    description:
      'Tender closed with zero accepted bids. No winner exists and contract award is disabled.',
  },
  FAILED: {
    label: 'Evaluation Failed',
    variant: 'red',
    description:
      'The backend evaluation run reported FAILED. Refresh status and request backend review before any further evaluation.',
  },
}

export function BackendEvaluationPanel({
  tender,
  summary,
  midnightStatusLabel,
  frozenBidSetCommitment,
  isEndpointEnabled,
  isLoadingStatus,
  isRunningEvaluation,
  statusError,
  actionError,
  notice,
  onRefreshStatus,
  onRunEvaluation,
}: BackendEvaluationPanelProps) {
  const status: BackendEvaluationStatus = summary?.status ?? 'NOT_STARTED'
  const meta = EVALUATION_STATUS_META[status]
  const effectiveFrozenSet = summary?.frozenBidSet ?? null
  const expectedFrozenSet = frozenBidSetCommitment ?? tender?.frozenBidSet ?? null
  const canTriggerEvaluate =
    isEndpointEnabled &&
    Boolean(tender?.id) &&
    summary?.tenderId === tender?.id &&
    summary?.canEvaluate === true &&
    /^[0-9a-f]{64}$/.test(effectiveFrozenSet ?? '') &&
    (expectedFrozenSet === null || expectedFrozenSet === effectiveFrozenSet) &&
    !statusError &&
    !isLoadingStatus &&
    !isRunningEvaluation &&
    status === 'NOT_STARTED'

  return (
    <Card variant="default" padding="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>Backend Evaluation Engine</CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={meta.variant} size="md">
              {meta.label}
            </Badge>
            <Badge variant="neutral" size="sm">
              Status: {status}
            </Badge>
            <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
              {isEndpointEnabled
                ? 'Integration Flag Enabled'
                : 'Flag Disabled (VITE_ENABLE_TENDER_EVALUATION=false)'}
            </Badge>
            <Badge variant="amber" size="sm">
              Midnight ZK:{' '}
              {midnightStatusLabel ??
                summary?.midnightVerificationStatus ??
                'Not Verified (Pending Midnight)'}
            </Badge>
            {isEndpointEnabled && tender && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoadingStatus || isRunningEvaluation}
                onClick={onRefreshStatus}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Evaluation
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          {meta.description} Rankings use backend results exclusively (lowest{' '}
          <span className="font-mono">total_price_minor</span> among eligible
          bids, resolving ties by earliest accepted{' '}
          <span className="font-mono">submission_sequence</span>). Manual
          winner replacement is disabled.
        </p>

        {isLoadingStatus && isEndpointEnabled && tender && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading backend evaluation status" />
            <span>
              Retrieving evaluation record from{' '}
              <span className="font-mono">
                GET /tenders/{tender.id}/evaluation
              </span>
              ...
            </span>
          </div>
        )}

        {(status === 'PENDING' || isRunningEvaluation) && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Spinner size="sm" label="Running backend evaluation" />
            <span>
              Executing deterministic backend evaluation against{' '}
              <span className="font-mono">expected_frozen_bid_set</span>... Do
              not duplicate requests.
            </span>
          </div>
        )}

        {statusError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Evaluation status unavailable: {statusError}</span>
            </div>
            {isEndpointEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshStatus}
              >
                Retry Status Check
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

        {(status === 'NO_ELIGIBLE_BID' || status === 'NO_BIDS') && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/70 px-4 py-3 text-xs text-red-800">
            <Inbox className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                {status === 'NO_BIDS'
                  ? 'Terminal NO_BIDS State — Award Disabled'
                  : 'No Eligible Winner Exists (NO_ELIGIBLE_BID) — Award Disabled'}
              </p>
              <p className="mt-0.5">
                {status === 'NO_BIDS'
                  ? 'Zero accepted bids exist for this tender. Winner selection and contract award cannot proceed.'
                  : 'Every submitted bid was disqualified during backend evaluation. Contract award remains permanently disabled.'}
              </p>
            </div>
          </div>
        )}

        {status === 'FAILED' && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Backend evaluation entered FAILED state. Refresh status and request
              backend review. Do not repeat the evaluation POST.
            </span>
          </div>
        )}

        <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Evaluation ID</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.evaluationId ?? 'Not assigned (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Method &amp; Algorithm</dt>
            <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
              {summary
                ? `${summary.evaluationMethod} · ${summary.algorithmVersion}`
                : 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Evaluated Timestamp</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.evaluatedAt
                ? formatDateTime(summary.evaluatedAt)
                : 'Not evaluated (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Rule Commitment</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.ruleCommitment ??
                tender?.ruleCommitment ??
                'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Frozen Bid Set</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {effectiveFrozenSet ?? 'Not frozen (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Backend Winner Quotation / Org</dt>
            <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
              {summary?.hasEligibleWinner
                ? `${summary.winnerQuotationId} (${summary.winnerSupplierOrganizationId})`
                : 'None (Null)'}
            </dd>
          </div>
        </dl>

        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Midnight ZK Separation:</strong> Deterministic backend
            evaluation output (<span className="font-mono">{status}</span>)
            does not establish Midnight zero-knowledge proof verification.
            Midnight status:{' '}
            <strong>
              {midnightStatusLabel ??
                summary?.midnightVerificationStatus ??
                'Not Verified (Pending Midnight)'}
            </strong>
            .
          </span>
        </div>

        {summary?.evaluationBlockReason && (
          <p className="text-xs text-[#64748B]">
            {summary.evaluationBlockReason}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            variant={canTriggerEvaluate ? 'primary' : 'outline'}
            size="sm"
            disabled={!canTriggerEvaluate}
            isLoading={isRunningEvaluation}
            onClick={() => {
              if (canTriggerEvaluate && effectiveFrozenSet) {
                onRunEvaluation(effectiveFrozenSet)
              }
            }}
            leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {isEndpointEnabled
              ? status === 'FAILED'
                ? 'Backend Review Required'
                : 'Run Backend Evaluation'
              : 'Run Backend Evaluation (Disabled: VITE_ENABLE_TENDER_EVALUATION=false)'}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled>
            {summary?.hasEligibleWinner
              ? 'Contract Award (Separate Step)'
              : 'No Eligible Winner — Award Disabled'}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled>
            Cardano Escrow (Separate Step)
          </Button>
        </div>
      </div>
    </Card>
  )
}

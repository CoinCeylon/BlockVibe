import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Inbox,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerTenderEvaluationRoute } from '../../../constants/routes'
import type {
  Tender,
  TenderClosureSummary,
  TenderClosureUiState,
} from '../../../types/tender'
import { formatDateTime } from '../../../utils/tenderFormatters'
import {
  isSafeHttpUrl,
  isValidCardanoTxHash,
} from '../../../utils/tenderMappers'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'
import { TenderClosureChecklist } from './TenderClosureChecklist'

export interface TenderClosureCardProps {
  tender: Tender
  summary: TenderClosureSummary
  isIntegrationMode: boolean
  isLoadingStatus?: boolean
  statusError?: string | null
  isProcessing: boolean
  actionError: string | null
  closeNotice?: { type: 'success' | 'warning'; message: string } | null
  showEvaluateShortcut?: boolean
  onRefreshStatus?: () => void
  onCloseDemo?: (
    outcome?: 'CLOSED' | 'RECONCILIATION_REQUIRED' | 'INCONSISTENT',
  ) => void
  onResetDemo?: () => void
}

const CLOSURE_STATE_META: Record<
  TenderClosureUiState,
  {
    label: string
    variant: 'neutral' | 'amber' | 'red' | 'emerald' | 'blue'
    description: string
  }
> = {
  NOT_READY: {
    label: 'Not Ready',
    variant: 'neutral',
    description:
      'Tender is awaiting the submission deadline or remaining preconditions before closure can start.',
  },
  READY: {
    label: 'Ready for Closure',
    variant: 'blue',
    description:
      'Submission deadline has passed and preconditions are satisfied. All accepted bids will be included prior to eligibility filtering.',
  },
  PENDING: {
    label: 'Pending Confirmation',
    variant: 'amber',
    description:
      'Closure operation is in progress and awaiting frozen bid-set anchor confirmation.',
  },
  RECONCILIATION_REQUIRED: {
    label: 'Reconciliation Required',
    variant: 'red',
    description:
      'An unresolved blockchain transaction outcome requires explicit reconciliation before closure can finalize.',
  },
  CLOSED: {
    label: 'Closed & Snapshot Finalized',
    variant: 'emerald',
    description:
      'Tender closed cleanly with frozen bid-set commitment. Evaluation is now permitted.',
  },
  NO_BIDS: {
    label: 'No Bids (Terminal)',
    variant: 'amber',
    description:
      'Terminal outcome with zero accepted bids. No winner, contract award, or escrow applies.',
  },
  INCONSISTENT: {
    label: 'Inconsistent State',
    variant: 'red',
    description:
      'Closure records require inspection or resolution before evaluation or retry can proceed.',
  },
}

export function TenderClosureCard({
  tender,
  summary,
  isIntegrationMode,
  isLoadingStatus = false,
  statusError = null,
  isProcessing,
  actionError,
  closeNotice = null,
  showEvaluateShortcut = true,
  onRefreshStatus,
  onCloseDemo,
  onResetDemo,
}: TenderClosureCardProps) {
  const meta = CLOSURE_STATE_META[summary.state]
  const hasValidTx = isValidCardanoTxHash(summary.cardanoTxId)
  const hasSafeExplorer = isSafeHttpUrl(summary.explorerUrl)

  return (
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <CardHeader className="mb-0">
            <CardTitle>Tender Closure &amp; Frozen Bid-Set Snapshot</CardTitle>
          </CardHeader>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={meta.variant} size="md">
            {meta.label}
          </Badge>
          <Badge variant="neutral" size="sm">
            State: {summary.state}
          </Badge>
          {summary.ruleVersion !== null && (
            <Badge variant="blue" size="sm">
              Rule v{summary.ruleVersion}
            </Badge>
          )}
          {summary.isSimulated ? (
            <Badge variant="amber" size="sm">
              Simulated Mock Closure
            </Badge>
          ) : (
            <Badge variant={summary.isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
              {summary.isEndpointEnabled
                ? 'Integration Flag Enabled'
                : 'Flag Disabled (VITE_ENABLE_TENDER_CLOSURE=false)'}
            </Badge>
          )}
          {isIntegrationMode && summary.isEndpointEnabled && onRefreshStatus && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isLoadingStatus || isProcessing}
              onClick={onRefreshStatus}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Refresh Status
            </Button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <p className="text-xs text-[#64748B]">
          {meta.description} Submission deadline:{' '}
          <strong className="text-[#0F172A]">
            {formatDateTime(tender.submissionDeadline)}
          </strong>{' '}
          ({summary.deadlinePassed ? 'Deadline Passed' : 'Open Window'}).
        </p>

        {(summary.state === 'PENDING' || isProcessing) && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Spinner size="sm" label="Processing tender closure" />
            <span>
              {isIntegrationMode
                ? 'Executing closure and checking Cardano anchor progress... Do not duplicate request.'
                : 'Preparing simulated Demo closure snapshot (excluding drafts, including all accepted bids)...'}
            </span>
          </div>
        )}

        {isLoadingStatus && isIntegrationMode && summary.isEndpointEnabled && (
          <div className="flex items-center gap-2.5 py-2 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading closure status" />
            <span>
              Retrieving closure status from{' '}
              <span className="font-mono">
                GET /tenders/{tender.id}/closure
              </span>
              ...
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
              <span>Closure status unavailable: {statusError}</span>
            </div>
            {onRefreshStatus && (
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

        {closeNotice && (
          <div
            role={closeNotice.type === 'success' ? 'status' : 'alert'}
            className={
              closeNotice.type === 'success'
                ? 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900'
                : 'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900'
            }
          >
            {closeNotice.type === 'success' ? (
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
            <span>{closeNotice.message}</span>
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

        {summary.state === 'NO_BIDS' && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Terminal Empty Tender Outcome (NO_BIDS — 0 Accepted Bids)
              </p>
              <p>
                This tender closed after its deadline with zero accepted bids
                {summary.excludedDraftCount !== null
                  ? ` (${summary.excludedDraftCount} unsubmitted draft(s) excluded)`
                  : ''}
                . No winner evaluation, contract award, or escrow funding can proceed.
              </p>
            </div>
          </div>
        )}

        {summary.state === 'RECONCILIATION_REQUIRED' && !actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Unresolved blockchain transaction outcome requires reconciliation before closure can reach CLOSED or unlock evaluation.
            </span>
          </div>
        )}

        {/* Closure Snapshot, Accepted Count & Transaction Evidence */}
        <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[#64748B]">Accepted Bid Count</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {summary.acceptedBidCount !== null
                ? `${summary.acceptedBidCount} accepted${
                    summary.isSimulated ? ' (Simulated)' : ''
                  }${
                    summary.excludedDraftCount
                      ? ` · ${summary.excludedDraftCount} draft excluded`
                      : ''
                  }`
                : 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Closed Timestamp</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {summary.closedAt
                ? formatDateTime(summary.closedAt)
                : 'Not closed yet'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Cardano Confirmations</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {summary.confirmations !== null
                ? `${summary.confirmations}${summary.network ? ` (${summary.network})` : ''}`
                : summary.network ?? 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Rule Revision</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {summary.ruleVersion !== null ? `v${summary.ruleVersion}` : 'Not recorded'}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">
              Frozen Bid-Set Commitment{' '}
              {summary.isSimulated && summary.frozenBidSetCommitment
                ? '(Simulated Demo Label — Not Real Anchor)'
                : ''}
            </dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
              {summary.frozenBidSetCommitment ?? 'Not frozen yet (Null)'}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">Cardano Closure Transaction ID</dt>
            <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#0F172A] break-all">
              {summary.cardanoTxId
                ? hasValidTx
                  ? summary.cardanoTxId
                  : 'Withheld (unrecognized tx hash format)'
                : 'Not recorded'}
            </dd>
          </div>
          {summary.ruleCommitment && (
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Rule Commitment</dt>
              <dd className="mt-0.5 font-mono text-[11px] text-[#0F172A] break-all">
                {summary.ruleCommitment}
              </dd>
            </div>
          )}
          {hasSafeExplorer && summary.explorerUrl && (
            <div className="sm:col-span-2 flex items-end">
              <a
                href={summary.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-[#059669] hover:underline"
              >
                Open Blockchain Explorer
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          )}
          {summary.orderedSubmissionRefs.length > 0 && (
            <div className="sm:col-span-2 lg:col-span-4 border-t border-[#E2E8F0] pt-2.5">
              <dt className="text-[#64748B]">
                All Accepted Bids Included by Sequence (Before Eligibility Filtering)
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {summary.orderedSubmissionRefs.map((ref) => (
                  <span
                    key={ref}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-[#0F172A]"
                  >
                    {ref}
                  </span>
                ))}
              </dd>
            </div>
          )}
        </dl>

        <TenderClosureChecklist items={summary.checklist} />

        {/* Evaluation Gate Banner */}
        {!summary.canEvaluate && summary.evaluationBlockReason && (
          <div className="flex items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs text-[#64748B]">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{summary.evaluationBlockReason}</span>
          </div>
        )}

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
          <p className="text-[11px] text-[#64748B]">
            {isIntegrationMode
              ? summary.isEndpointEnabled
                ? `Endpoint: POST /tenders/${tender.id}/close ({ expected_rule_version }); timeout, 409, or 503 refreshes GET status without retrying POST.`
                : summary.closureBlockReason
              : 'Demo Mode: closure snapshot, count, and frozen reference are simulated locally; real /close and /closure endpoints remain disabled.'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {isIntegrationMode ? (
              <Button
                type="button"
                variant={summary.canClose ? 'primary' : 'outline'}
                size="sm"
                isLoading={isProcessing}
                disabled={!summary.canClose || isProcessing || isLoadingStatus}
                title={summary.closureBlockReason ?? undefined}
                onClick={() => onCloseDemo?.('CLOSED')}
                leftIcon={
                  summary.isEndpointEnabled ? (
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
              >
                {!summary.isEndpointEnabled
                  ? 'Close Tender (Flag Disabled)'
                  : summary.isRecoveryRequired
                    ? 'Recover & Reconcile Closure'
                    : summary.isResumableState
                      ? 'Resume Closure'
                      : 'Close Tender'}
              </Button>
            ) : (
              <>
                {summary.state === 'RECONCILIATION_REQUIRED' && onResetDemo && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    isLoading={isProcessing}
                    onClick={onResetDemo}
                    leftIcon={
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                  >
                    Demo: Reconcile &amp; Reset
                  </Button>
                )}

                {tender.status === 'Open' && (
                  <Button
                    type="button"
                    variant={summary.canClose ? 'primary' : 'outline'}
                    size="sm"
                    isLoading={isProcessing}
                    disabled={!summary.canClose || isProcessing}
                    title={summary.closureBlockReason ?? undefined}
                    onClick={() => onCloseDemo?.('CLOSED')}
                    leftIcon={
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    }
                  >
                    {summary.state === 'INCONSISTENT'
                      ? 'Retry Closure (Demo)'
                      : 'Close Tender (Demo Simulation)'}
                  </Button>
                )}

                {showEvaluateShortcut && summary.canEvaluate && (
                  <Link to={getBuyerTenderEvaluationRoute(tender.id)}>
                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={
                        <ArrowRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      }
                    >
                      Proceed to Evaluation
                    </Button>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  )
}

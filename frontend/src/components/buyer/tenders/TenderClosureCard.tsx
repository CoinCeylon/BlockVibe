import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'
import { TenderClosureChecklist } from './TenderClosureChecklist'

export interface TenderClosureCardProps {
  tender: Tender
  summary: TenderClosureSummary
  isIntegrationMode: boolean
  isProcessing: boolean
  actionError: string | null
  showEvaluateShortcut?: boolean
  onCloseDemo?: (
    outcome?: 'closed' | 'reconciliation_required' | 'failed',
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
  waiting: {
    label: 'Waiting for Closure',
    variant: 'neutral',
    description:
      'Closure collects all accepted bids after the submission deadline and excludes unsubmitted drafts.',
  },
  processing: {
    label: 'Processing Closure',
    variant: 'blue',
    description:
      'Collecting accepted submissions ordered by submission sequence and preparing the frozen bid-set snapshot.',
  },
  reconciliation_required: {
    label: 'Reconciliation Required',
    variant: 'red',
    description:
      'An unresolved blockchain or transaction state must be reconciled before tender closure can complete.',
  },
  closed: {
    label: 'Closed & Snapshot Ready',
    variant: 'emerald',
    description:
      'Tender submission window closed and accepted quotations were ordered into the bid-set snapshot.',
  },
  failed: {
    label: 'Closure Failed',
    variant: 'red',
    description:
      'Tender closure validation or execution failed. Resolve outstanding prerequisites before retrying.',
  },
}

export function TenderClosureCard({
  tender,
  summary,
  isIntegrationMode,
  isProcessing,
  actionError,
  showEvaluateShortcut = true,
  onCloseDemo,
  onResetDemo,
}: TenderClosureCardProps) {
  const meta = CLOSURE_STATE_META[summary.state]

  return (
    <Card variant="default" padding="md">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck
            className="h-4 w-4 text-[#059669]"
            aria-hidden="true"
          />
          <CardHeader className="mb-0">
            <CardTitle>Tender Closure &amp; Frozen Bid-Set Readiness</CardTitle>
          </CardHeader>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={meta.variant} size="md">
            {summary.state === 'closed' && summary.isEmptyTender
              ? 'Closed — Empty Tender (0 Bids)'
              : meta.label}
          </Badge>
          {summary.isSimulated ? (
            <Badge variant="amber" size="sm">
              Simulated Demo Closure
            </Badge>
          ) : (
            <Badge variant="blue" size="sm">
              Integration API Pending Confirmation
            </Badge>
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

        {summary.state === 'processing' && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Spinner size="sm" label="Processing tender closure" />
            <span>
              Preparing closure snapshot in Demo Mode (excluding drafts, sorting accepted bids)...
            </span>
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

        {summary.state === 'closed' && summary.isEmptyTender && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <Inbox className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">Empty Tender Outcome (0 Accepted Bids)</p>
              <p>
                This tender closed after its deadline with zero accepted bids (
                {summary.excludedDraftCount ?? 0} draft(s) excluded). No winner evaluation can run.
              </p>
            </div>
          </div>
        )}

        {summary.state === 'reconciliation_required' && !actionError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Unresolved blockchain or anchor operation detected. Reconcile before finalizing tender closure or unlocking evaluation.
            </span>
          </div>
        )}

        {/* Accepted Bid Count & Frozen Bid-Set Commitment Summary */}
        <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-3">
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
                : 'Pending Closure API'}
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
          {summary.orderedSubmissionRefs.length > 0 && (
            <div className="sm:col-span-3 border-t border-[#E2E8F0] pt-2.5">
              <dt className="text-[#64748B]">
                Submission Sequence Order (Before Eligibility Filtering)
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
              ? summary.closureBlockReason
              : summary.isSimulated
                ? 'Demo Mode: closure snapshot, count, and frozen reference are simulated locally; no real blockchain anchor or backend endpoint is invoked.'
                : ''}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {isIntegrationMode ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled
                title={summary.closureBlockReason ?? undefined}
                leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Close Tender (Pending Backend API)
              </Button>
            ) : (
              <>
                {summary.state === 'reconciliation_required' && onResetDemo && (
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
                    variant={summary.canCloseInDemo ? 'primary' : 'outline'}
                    size="sm"
                    isLoading={isProcessing}
                    disabled={!summary.canCloseInDemo || isProcessing}
                    title={summary.closureBlockReason ?? undefined}
                    onClick={() => onCloseDemo?.('closed')}
                    leftIcon={
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    }
                  >
                    {summary.state === 'failed'
                      ? 'Retry Closure (Demo)'
                      : 'Close Tender (Demo Simulation)'}
                  </Button>
                )}

                {showEvaluateShortcut &&
                  summary.canEvaluate && (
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

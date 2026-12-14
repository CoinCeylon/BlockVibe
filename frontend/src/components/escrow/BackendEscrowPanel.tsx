import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Unlock,
  Vault,
} from 'lucide-react'
import { useState } from 'react'
import type { EscrowOperationKind } from '../../services/adapters/escrowAdapter'
import type {
  BackendEscrowOperationState,
  BackendEscrowStatus,
  ContractEscrowSummary,
} from '../../types/escrow'
import {
  DEMO_ESCROW_LOVELACE,
  MIN_ESCROW_CONFIRMATIONS,
  formatLovelaceAsTestAda,
} from '../../utils/contractEscrow'
import { formatDateTime, formatLkr } from '../../utils/tenderFormatters'
import { DEMO_ESCROW_DISPLAY_LABEL } from '../../utils/transactionFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../ui'

export interface BackendEscrowPanelProps {
  contractId: string | null
  contractValueLkr?: number | null
  summary: ContractEscrowSummary | null
  isIntegrationMode: boolean
  isEndpointEnabled: boolean
  isLoadingStatus: boolean
  isMutating: boolean
  statusError: string | null
  actionError: string | null
  notice: { type: 'success' | 'warning'; message: string } | null
  onRefreshStatus: () => void
  onExecuteAction: (
    operation: EscrowOperationKind,
    acknowledged: boolean,
  ) => void
}

const ESCROW_STATUS_META: Record<
  BackendEscrowStatus,
  { label: string; variant: 'neutral' | 'amber' | 'blue' | 'emerald' | 'red' }
> = {
  NOT_FOUND: { label: 'Not Initialized (NOT_FOUND)', variant: 'neutral' },
  PENDING: { label: 'Pending On-Chain', variant: 'amber' },
  LOCKED: { label: 'Locked in Escrow', variant: 'blue' },
  RELEASED: { label: 'Released', variant: 'emerald' },
  REFUNDED: { label: 'Refunded', variant: 'emerald' },
  SPENT_UNVERIFIED: { label: 'Spent (Unverified)', variant: 'red' },
}

const OPERATION_STATE_META: Record<
  BackendEscrowOperationState,
  { label: string; variant: 'neutral' | 'amber' | 'red' | 'emerald' }
> = {
  NOT_STARTED: { label: 'Op: Not Started', variant: 'neutral' },
  PENDING: { label: 'Op: Pending', variant: 'amber' },
  RECONCILIATION_REQUIRED: {
    label: 'Op: Reconciliation Required',
    variant: 'red',
  },
  COMPLETED: { label: 'Op: Completed', variant: 'emerald' },
  FAILED: { label: 'Op: Failed', variant: 'red' },
}

export function BackendEscrowPanel({
  contractId,
  contractValueLkr,
  summary,
  isIntegrationMode,
  isEndpointEnabled,
  isLoadingStatus,
  isMutating,
  statusError,
  actionError,
  notice,
  onRefreshStatus,
  onExecuteAction,
}: BackendEscrowPanelProps) {
  const [acknowledged, setAcknowledged] = useState(false)

  const status: BackendEscrowStatus = summary?.status ?? 'NOT_FOUND'
  const operationState: BackendEscrowOperationState =
    summary?.operationState ?? 'NOT_STARTED'
  const statusMeta = ESCROW_STATUS_META[status]
  const opMeta = OPERATION_STATE_META[operationState]

  const effectiveLkrValue = summary?.contractValueLkr ?? contractValueLkr ?? null
  const isUncertainOrReconciling = Boolean(
    isLoadingStatus ||
      isMutating ||
      status === 'PENDING' ||
      operationState === 'PENDING' ||
      summary?.isReconciliationRequired ||
      summary?.isSpentUnverified,
  )
  const isSettledTerminal = status === 'RELEASED' || status === 'REFUNDED'
  const canLock = Boolean(
    isIntegrationMode &&
      isEndpointEnabled &&
      !isUncertainOrReconciling &&
      !isSettledTerminal &&
      summary?.canLock,
  )
  const canRelease = Boolean(
    isIntegrationMode &&
      isEndpointEnabled &&
      !isUncertainOrReconciling &&
      !isSettledTerminal &&
      summary?.canRelease,
  )
  const canRefund = Boolean(
    isIntegrationMode &&
      isEndpointEnabled &&
      !isUncertainOrReconciling &&
      !isSettledTerminal &&
      summary?.canRefund,
  )
  const hasAnyPermission = canLock || canRelease || canRefund
  const awaitingSettlementConfirmations = Boolean(
    isSettledTerminal && !summary?.isSettlementSuccess && !summary?.isSimulated,
  )
  const confirmationsCount = summary?.confirmations ?? null
  const minConfirmations =
    summary?.minimumConfirmationsRequired ?? MIN_ESCROW_CONFIRMATIONS

  const handleAction = (op: EscrowOperationKind) => {
    if (!acknowledged || isUncertainOrReconciling || isSettledTerminal) return
    onExecuteAction(op, true)
    setAcknowledged(false)
  }

  return (
    <Card variant="default" padding="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Vault className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>Cardano Escrow Integration (Proposed API)</CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={
                (status === 'RELEASED' || status === 'REFUNDED') &&
                !summary?.isSettlementSuccess
                  ? 'amber'
                  : statusMeta.variant
              }
              size="md"
            >
              {statusMeta.label}
            </Badge>
            <Badge variant={opMeta.variant} size="sm">
              {opMeta.label}
            </Badge>
            {isIntegrationMode ? (
              <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
                {isEndpointEnabled
                  ? 'Flag Enabled'
                  : 'Flag Disabled (VITE_ENABLE_ESCROW_INTEGRATION=false)'}
              </Badge>
            ) : (
              <Badge variant="amber" size="sm">
                Demo Simulation (No Real Cardano Tx)
              </Badge>
            )}
            {isIntegrationMode && isEndpointEnabled && contractId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoadingStatus || isMutating}
                onClick={onRefreshStatus}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Escrow
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          Backend-orchestrated Cardano Preprod escrow transitions send strictly{' '}
          <span className="font-mono">{'{ acknowledged: true }'}</span> after
          explicit buyer confirmation—with zero browser wallet connections,
          credentials, signatures, amounts, or direct Cardano service calls from
          the frontend. Action availability uses strictly backend{' '}
          <span className="font-mono">can_lock</span>,{' '}
          <span className="font-mono">can_release</span>, and{' '}
          <span className="font-mono">can_refund</span> permissions (never
          frontend deadline checks).
        </p>

        {isLoadingStatus && isIntegrationMode && isEndpointEnabled && contractId && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading Cardano escrow state" />
            <span>
              Retrieving escrow record from{' '}
              <span className="font-mono">
                GET /contracts/{contractId}/escrow
              </span>
              ...
            </span>
          </div>
        )}

        {(summary?.pendingStage === 'lock' ||
          summary?.pendingStage === 'settlement' ||
          isMutating) && (
          <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <Spinner size="sm" label="Processing Cardano escrow operation" />
            <span>
              {summary?.pendingStage === 'lock'
                ? 'Pending Escrow Lock: awaiting backend Preprod lock transaction confirmation.'
                : summary?.pendingStage === 'settlement'
                  ? `Pending Escrow Settlement: awaiting backend-confirmed settlement evidence (minimum ${minConfirmations} confirmations).`
                  : 'Escrow transaction is in flight.'}{' '}
              Duplicate actions are disabled; refresh GET status rather than
              retrying POST requests.
            </span>
          </div>
        )}

        {awaitingSettlementConfirmations && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Awaiting Confirmed Settlement Evidence:</strong> Status is{' '}
              <span className="font-mono">{status}</span>, but confirmed
              settlement requires backend <span className="font-mono">COMPLETED</span>{' '}
              status, settlement transaction evidence, and at least{' '}
              <strong>{minConfirmations} confirmations</strong> (reported:{' '}
              {confirmationsCount ?? 0}).
            </span>
          </div>
        )}

        {summary?.isSettlementSuccess && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <span>
              <strong>Verified Escrow Settlement ({status}):</strong> Backend
              confirmed <span className="font-mono">{operationState}</span>{' '}
              settlement ({confirmationsCount} confirmations, minimum{' '}
              {minConfirmations} met) for {summary.escrowDepositLabel} on{' '}
              <span className="font-mono">{summary.network}</span>. Further lock,
              release, and refund actions are disabled.
            </span>
          </div>
        )}

        {summary?.isSpentUnverified && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>SPENT_UNVERIFIED Warning:</strong> Escrow UTxO appears
              spent without verified settlement confirmation. Settlement is not
              considered successful until backend reconciliation completes.
            </span>
          </div>
        )}

        {summary?.isReconciliationRequired && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              <strong>Reconciliation Required:</strong> Refresh{' '}
              <span className="font-mono">GET /escrow</span> before initiating
              further operations. Automatic POST retries are disabled.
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
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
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

        {/* Strict Separation of DEMO Escrow — 5 test ADA vs LKR Contract Value */}
        <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">
              {summary?.escrowDepositLabel ?? DEMO_ESCROW_DISPLAY_LABEL}
            </dt>
            <dd className="mt-0.5 text-sm font-bold text-[#059669]">
              {summary?.escrowDepositLabel ?? DEMO_ESCROW_DISPLAY_LABEL}
            </dd>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              {summary?.amountAdaDisplay ??
                formatLovelaceAsTestAda(DEMO_ESCROW_LOVELACE)}{' '}
              · {summary?.network ?? 'preprod'}
            </p>
          </div>
          <div>
            <dt className="text-[#64748B]">
              Procurement Contract Value (Separate)
            </dt>
            <dd className="mt-0.5 text-sm font-bold text-[#0F172A]">
              {effectiveLkrValue !== null
                ? `${formatLkr(effectiveLkrValue)} (No FX Conversion)`
                : 'Not recorded (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Network Fee (fees_lovelace)</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.feesAdaDisplay ?? 'Not reported (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">
              Confirmations (Min {minConfirmations} for Settlement)
            </dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {confirmationsCount !== null
                ? `${confirmationsCount} confirmation(s)`
                : '0 / Null'}{' '}
              {summary?.hasRequiredSettlementConfirmations
                ? '· Confirmed threshold met'
                : '· Awaiting 2+ confirmations'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">
              Backend Deadline (Permissions Backend-Controlled)
            </dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {summary?.deadlineAt
                ? formatDateTime(summary.deadlineAt)
                : 'Not reported (Null)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Authorization Mode</dt>
            <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
              {summary?.authorizationMode ?? 'Not reported (Null)'}
              {summary?.isDemoAuthorized ? ' (DEMO Only)' : ''}
            </dd>
          </div>
          {(summary?.escrowCommitment || summary?.ruleCommitment) && (
            <div className="sm:col-span-2 lg:col-span-1">
              <dt className="text-[#64748B]">Optional Commitment Metadata</dt>
              <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                {summary.escrowCommitment ?? summary.ruleCommitment}
              </dd>
            </div>
          )}
          {(summary?.datumHash || summary?.scriptAddress) && (
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Optional Datum / Validator Ref</dt>
              <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                {summary.datumHash ?? summary.scriptAddress}
              </dd>
            </div>
          )}
          {summary?.errorCode && (
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-red-700">Escrow Error Code</dt>
              <dd className="mt-0.5 font-mono font-semibold text-red-700">
                {summary.errorCode}
              </dd>
            </div>
          )}
        </dl>

        {/* Separate Lock Transaction vs Settlement Transaction (Release / Refund) */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#0F172A]">Lock Transaction</p>
              <Badge
                variant={
                  summary?.pendingStage === 'lock'
                    ? 'amber'
                    : summary?.lockTxId
                      ? 'blue'
                      : 'neutral'
                }
                size="sm"
              >
                {summary?.pendingStage === 'lock'
                  ? 'Pending Lock'
                  : summary?.lockTxId
                    ? 'Lock Recorded'
                    : 'Not Locked'}
              </Badge>
            </div>
            <dl className="mt-2.5 space-y-1.5">
              <div>
                <dt className="text-[#64748B]">Lock Tx Hash</dt>
                <dd className="mt-0.5 font-mono break-all text-[#0F172A]">
                  {summary?.lockTxId ?? 'Not locked (Null)'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Locked At</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">
                  {summary?.lockedAt
                    ? formatDateTime(summary.lockedAt)
                    : 'Pending lock confirmation'}
                </dd>
              </div>
            </dl>
            {summary?.lockExplorerUrl && (
              <a
                href={summary.lockExplorerUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2.5 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                View Lock Tx on Preprod Cardanoscan
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-[#0F172A]">
                Settlement Transaction (
                {summary?.settlementKind === 'refund'
                  ? 'Buyer Refund'
                  : summary?.settlementKind === 'release'
                    ? 'Supplier Release'
                    : 'Release / Refund'}
                )
              </p>
              <Badge
                variant={
                  summary?.isSettlementSuccess
                    ? 'emerald'
                    : summary?.pendingStage === 'settlement'
                      ? 'amber'
                      : 'neutral'
                }
                size="sm"
              >
                {summary?.isSettlementSuccess
                  ? `Confirmed (${confirmationsCount ?? 0}+ conf)`
                  : summary?.pendingStage === 'settlement'
                    ? 'Pending Settlement'
                    : 'Not Settled'}
              </Badge>
            </div>
            <dl className="mt-2.5 space-y-1.5">
              <div>
                <dt className="text-[#64748B]">Settlement Tx Hash</dt>
                <dd className="mt-0.5 font-mono break-all text-[#0F172A]">
                  {summary?.settlementTxId ?? 'Not settled (Null)'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Settled At</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">
                  {summary?.settlementAt
                    ? formatDateTime(summary.settlementAt)
                    : 'Awaiting confirmed release or refund'}
                </dd>
              </div>
            </dl>
            {summary?.settlementExplorerUrl && (
              <a
                href={summary.settlementExplorerUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-2.5 inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline"
              >
                View Settlement Tx on Preprod Cardanoscan
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {isIntegrationMode && isEndpointEnabled && hasAnyPermission && (
          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
            />
            <span>
              I explicitly acknowledge initiating this backend Cardano Preprod
              escrow transaction ({'{ acknowledged: true }'}).
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            variant={canLock && acknowledged ? 'primary' : 'outline'}
            size="sm"
            disabled={!canLock || !acknowledged || isUncertainOrReconciling}
            isLoading={isMutating && canLock}
            onClick={() => handleAction('lock')}
            leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {isEndpointEnabled
              ? 'Lock DEMO Escrow (5 test ADA)'
              : 'Lock Escrow (Disabled: VITE_ENABLE_ESCROW_INTEGRATION=false)'}
          </Button>
          <Button
            type="button"
            variant={canRelease && acknowledged ? 'primary' : 'outline'}
            size="sm"
            disabled={
              !canRelease ||
              !acknowledged ||
              isUncertainOrReconciling ||
              isSettledTerminal
            }
            isLoading={isMutating && canRelease}
            onClick={() => handleAction('release')}
            leftIcon={<Unlock className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Release Escrow
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={
              !canRefund ||
              !acknowledged ||
              isUncertainOrReconciling ||
              isSettledTerminal
            }
            isLoading={isMutating && canRefund}
            onClick={() => handleAction('refund')}
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Refund Escrow
          </Button>
        </div>
      </div>
    </Card>
  )
}

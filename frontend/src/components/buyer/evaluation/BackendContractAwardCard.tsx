import {
  AlertCircle,
  AlertTriangle,
  Award,
  CheckCircle2,
  FileCheck2,
  Lock,
  RefreshCw,
} from 'lucide-react'
import type {
  BackendContractStatus,
  BackendContractSummary,
  ContractAwardReadiness,
} from '../../../types/contract'
import { DEMO_ESCROW_AMOUNT_ADA, DEMO_ESCROW_NETWORK_LABEL } from '../../../utils/contractAward'
import { formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface BackendContractAwardCardProps {
  tenderId: string | null
  contract: BackendContractSummary | null
  readiness: ContractAwardReadiness
  isEndpointEnabled: boolean
  isLoading: boolean
  isAwarding: boolean
  statusError: string | null
  actionError: string | null
  notice: { type: 'success' | 'warning'; message: string } | null
  onRefreshContract: () => void
  onOpenAwardConfirm: () => void
}

const CONTRACT_STATUS_META: Record<
  BackendContractStatus,
  { label: string; variant: 'emerald' | 'blue' | 'amber' | 'red' | 'neutral' }
> = {
  awarded: { label: 'Awarded', variant: 'emerald' },
  in_delivery: { label: 'In Delivery', variant: 'blue' },
  delivery_accepted: { label: 'Delivery Accepted', variant: 'emerald' },
  completed: { label: 'Completed', variant: 'emerald' },
  cancelled: { label: 'Cancelled', variant: 'red' },
  disputed: { label: 'Disputed', variant: 'amber' },
}

export function BackendContractAwardCard({
  tenderId,
  contract,
  readiness,
  isEndpointEnabled,
  isLoading,
  isAwarding,
  statusError,
  actionError,
  notice,
  onRefreshContract,
  onOpenAwardConfirm,
}: BackendContractAwardCardProps) {
  const statusMeta = contract ? CONTRACT_STATUS_META[contract.status] : null

  return (
    <Card variant="default" padding="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>Contract Award Integration (Proposed API)</CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMeta && contract ? (
              <Badge variant={statusMeta.variant} size="md">
                {statusMeta.label} ({contract.status})
              </Badge>
            ) : (
              <Badge variant="neutral" size="md">
                Not Awarded Yet
              </Badge>
            )}
            <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
              {isEndpointEnabled
                ? 'Flag Enabled'
                : 'Flag Disabled (VITE_ENABLE_CONTRACT_AWARD=false)'}
            </Badge>
            {contract?.isDemoAuthorized && (
              <Badge variant="amber" size="sm">
                DEMO Authorization Only
              </Badge>
            )}
            {contract?.isGenuineMidnightAuthorized && (
              <Badge variant="emerald" size="sm">
                Genuine Midnight Authorized
              </Badge>
            )}
            {isEndpointEnabled && tenderId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoading || isAwarding}
                onClick={onRefreshContract}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Contract
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          Contract award binds strictly to the authoritative backend evaluation
          winner and requires explicit buyer confirmation after Midnight
          verification or explicit backend DEMO authorization. Manual winner
          replacement is disabled.
        </p>

        {isLoading && isEndpointEnabled && tenderId && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading tender contract" />
            <span>
              Checking <span className="font-mono">GET /tenders/{tenderId}/contract</span>...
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
            {isEndpointEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRefreshContract}
              >
                Retry GET Contract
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

        {contract ? (
          <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-[#64748B]">Contract Reference &amp; ID</dt>
              <dd className="mt-0.5 font-mono font-semibold break-all text-[#0F172A]">
                {contract.reference} ({contract.contractId})
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Contract Value (Procurement)</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#059669]">
                {formatLkr(contract.contractValueLkr)} ({contract.currency})
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Authorization Mode</dt>
              <dd className="mt-0.5 font-mono font-medium text-[#0F172A]">
                {contract.authorizationMode ?? 'Not recorded (Null)'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Authoritative Evaluation ID</dt>
              <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                {contract.evaluationId}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Winning Quotation ID</dt>
              <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                {contract.quotationId}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Supplier Organization ID</dt>
              <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                {contract.supplierOrganizationId}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Awarded At</dt>
              <dd className="mt-0.5 font-medium text-[#0F172A]">
                {formatDateTime(contract.awardedAt)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivery Due At</dt>
              <dd className="mt-0.5 font-medium text-[#0F172A]">
                {contract.deliveryDueAt
                  ? formatDateTime(contract.deliveryDueAt)
                  : 'Not specified (Null)'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Demo Escrow Deposit (Separate)</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {DEMO_ESCROW_AMOUNT_ADA} ADA on {DEMO_ESCROW_NETWORK_LABEL} (No LKR Conversion)
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-[#64748B]">Contract Terms</dt>
              <dd className="mt-0.5 font-medium text-[#0F172A]">
                {contract.terms ?? 'No additional terms recorded (Null)'}
              </dd>
            </div>
          </dl>
        ) : (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
            <p className="font-semibold text-[#0F172A]">
              Award Prerequisite Status: {readiness.authorizationSourceLabel}
            </p>
            <p className="mt-1">
              {readiness.blockReason ??
                'All award prerequisites satisfied. Confirm explicitly to create the contract record.'}
            </p>
            <p className="mt-1.5 text-[11px]">
              Procurement value remains denominated strictly in <strong>LKR</strong>;
              simulated blockchain escrow deposits use{' '}
              <strong>
                {DEMO_ESCROW_AMOUNT_ADA} ADA on {DEMO_ESCROW_NETWORK_LABEL}
              </strong>{' '}
              with no LKR-to-ADA conversion.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            variant={readiness.canAward ? 'primary' : 'outline'}
            size="sm"
            disabled={!readiness.canAward || isAwarding}
            isLoading={isAwarding}
            onClick={onOpenAwardConfirm}
            leftIcon={
              readiness.alreadyAwarded ? (
                <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
          >
            {readiness.alreadyAwarded
              ? `Contract Already Awarded (${contract?.reference ?? 'Recorded'})`
              : isEndpointEnabled
                ? 'Review & Confirm Contract Award'
                : 'Confirm Contract Award (Disabled: VITE_ENABLE_CONTRACT_AWARD=false)'}
          </Button>
          <Button type="button" variant="outline" size="sm" disabled>
            Initialize Cardano Escrow ({DEMO_ESCROW_AMOUNT_ADA} ADA Demo — Pending API)
          </Button>
        </div>
      </div>
    </Card>
  )
}

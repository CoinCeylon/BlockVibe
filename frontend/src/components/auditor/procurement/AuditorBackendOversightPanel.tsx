import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import type {
  AuditorTenderEventsPage,
  AuditorTenderRecordsSummary,
  BackendAnchorStatus,
  BackendAuditOutcome,
} from '../../../types/audit'
import { formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Spinner } from '../../ui'

export interface AuditorBackendOversightPanelProps {
  tenderId: string | null
  records: AuditorTenderRecordsSummary | null
  eventsPage: AuditorTenderEventsPage | null
  isEndpointEnabled: boolean
  isLoading: boolean
  error: string | null
  onRefresh: () => void
  onNextEventsPage: () => void
  onPrevEventsPage: () => void
}

const ANCHOR_STATUS_BADGE: Record<
  BackendAnchorStatus,
  { label: string; variant: 'amber' | 'emerald' | 'red' }
> = {
  pending: { label: 'pending', variant: 'amber' },
  confirmed: { label: 'confirmed', variant: 'emerald' },
  failed: { label: 'failed', variant: 'red' },
}

const OUTCOME_BADGE: Record<
  BackendAuditOutcome,
  { label: string; variant: 'emerald' | 'amber' | 'red' }
> = {
  success: { label: 'success', variant: 'emerald' },
  pending: { label: 'pending', variant: 'amber' },
  failure: { label: 'failure', variant: 'red' },
}

export function AuditorBackendOversightPanel({
  tenderId,
  records,
  eventsPage,
  isEndpointEnabled,
  isLoading,
  error,
  onRefresh,
  onNextEventsPage,
  onPrevEventsPage,
}: AuditorBackendOversightPanelProps) {
  return (
    <Card variant="default" padding="lg">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>
                Auditor Tender Oversight &amp; Anchor Evidence (Proposed Read-Only API)
              </CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="navy"
              size="sm"
              icon={<Eye className="h-3 w-3" aria-hidden="true" />}
            >
              Read-Only Access
            </Badge>
            <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
              {isEndpointEnabled
                ? 'Flag Enabled'
                : 'Flag Disabled (VITE_ENABLE_AUDITOR_INTEGRATION=false)'}
            </Badge>
            {isEndpointEnabled && tenderId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoading}
                onClick={onRefresh}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Audit Record
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Confidentiality Boundary:</strong> Strictly organization-scoped,
            read-only oversight displaying commitments, Cardano anchors, evaluation,
            verification, contract award, and escrow evidence. Sealed bid payloads,
            salts, private PDF documents, and signing keys are never requested or exposed.
          </span>
        </div>

        {isLoading && isEndpointEnabled && tenderId && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading auditor tender oversight" />
            <span>
              Querying <span className="font-mono">GET /auditor/tenders/{tenderId}/records</span> and events...
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {isEndpointEnabled && (
              <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
                Retry
              </Button>
            )}
          </div>
        )}

        {!records && !isLoading && !error && (
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
            {isEndpointEnabled
              ? 'Select or enter an authorized tender UUID to inspect commitments, anchors, lifecycle evidence, and paginated audit events.'
              : 'Proposed auditor endpoints (GET /auditor/tenders/{id}/records, GET /auditor/tenders/{id}/events) remain disabled by default (VITE_ENABLE_AUDITOR_INTEGRATION=false).'}
          </div>
        )}

        {records && (
          <>
            {/* Commitments & Summary */}
            <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-[#64748B]">Tender Reference &amp; Status</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                  {records.reference} ({records.tenderStatus})
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Accepted Bid Count</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {records.acceptedBidCount !== null
                    ? `${records.acceptedBidCount} accepted`
                    : 'Not recorded (Null)'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Rule Commitment</dt>
                <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                  {records.ruleCommitment ?? 'Not anchored (Null)'}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Frozen Bid-Set Commitment</dt>
                <dd className="mt-0.5 font-mono font-medium break-all text-[#0F172A]">
                  {records.frozenBidSet ?? 'Not frozen (Null)'}
                </dd>
              </div>
            </dl>

            {/* Blockchain Commitment Anchors (Rule, Bid, Frozen Bid Set) */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Commitment Anchors ({records.anchors.length})
              </h3>
              {records.anchors.length === 0 ? (
                <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
                  No rule, bid, or frozen commitment anchors recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#64748B] uppercase">
                      <tr>
                        <th className="px-3.5 py-2.5">Anchor Type</th>
                        <th className="px-3.5 py-2.5">Commitment</th>
                        <th className="px-3.5 py-2.5">Status</th>
                        <th className="px-3.5 py-2.5">Confirmations</th>
                        <th className="px-3.5 py-2.5">Tx Hash / Explorer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] bg-white">
                      {records.anchors.map((anchor, idx) => {
                        const badge = ANCHOR_STATUS_BADGE[anchor.status]
                        return (
                          <tr key={anchor.anchorId ?? `${anchor.anchorType}-${idx}`}>
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-[#0F172A]">
                              {anchor.anchorType}
                            </td>
                            <td className="max-w-xs px-3.5 py-2.5 font-mono break-all text-[#64748B]">
                              {anchor.commitment ?? 'Null'}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <Badge variant={badge.variant} size="sm">
                                {badge.label}
                              </Badge>
                            </td>
                            <td className="px-3.5 py-2.5 text-[#0F172A]">
                              {anchor.confirmations !== null
                                ? `${anchor.confirmations} (${anchor.network})`
                                : `0 / Null (${anchor.network})`}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono text-[#0F172A]">
                              {anchor.txHash
                                ? `${anchor.txHash.slice(0, 10)}...${anchor.txHash.slice(-6)}`
                                : 'Null'}
                              {anchor.explorerUrl && (
                                <a
                                  href={anchor.explorerUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ml-2 inline-flex items-center gap-1 font-sans font-semibold text-[#2563EB] hover:underline"
                                >
                                  Explorer
                                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                </a>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Nullable Lifecycle Evidence Grid */}
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <p className="font-semibold text-[#0F172A]">Evaluation Evidence</p>
                {records.evaluation ? (
                  <div className="mt-2 space-y-1 text-[#64748B]">
                    <p>
                      Status: <strong className="text-[#0F172A]">{records.evaluation.status}</strong> ·{' '}
                      {records.evaluation.evaluationMethod ?? 'lowest_price_eligible'}
                    </p>
                    <p className="font-mono break-all">
                      Eval ID: {records.evaluation.evaluationId ?? 'Null'} · Winner Quotation:{' '}
                      {records.evaluation.winnerQuotationId ?? 'None (Null)'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[#64748B]">Not available (Null)</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <p className="font-semibold text-[#0F172A]">
                  Midnight Verification Evidence
                </p>
                {records.verification ? (
                  <div className="mt-2 space-y-1 text-[#64748B]">
                    <p>
                      Status: <strong className="text-[#0F172A]">{records.verification.status}</strong> ·{' '}
                      Source:{' '}
                      <strong>
                        {records.verification.verificationSource ?? 'Null'}
                        {records.verification.isDemoAuthorized
                          ? ' (DEMO Authorization Only)'
                          : ''}
                      </strong>
                    </p>
                    <p className="font-mono break-all">
                      Proof Ref: {records.verification.proofRef ?? 'Null'} · Midnight Tx:{' '}
                      {records.verification.midnightTxId ?? 'Null'}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[#64748B]">Not available (Null)</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <p className="font-semibold text-[#0F172A]">Contract Award Evidence</p>
                {records.contract ? (
                  <div className="mt-2 space-y-1 text-[#64748B]">
                    <p>
                      Ref: <strong className="font-mono text-[#0F172A]">{records.contract.reference}</strong> ·{' '}
                      Status: <strong>{records.contract.status}</strong>
                    </p>
                    <p>
                      Value:{' '}
                      <strong className="text-[#059669]">
                        {records.contract.contractValueLkr !== null
                          ? formatLkr(records.contract.contractValueLkr)
                          : 'Null'}
                      </strong>{' '}
                      · Mode: {records.contract.authorizationMode ?? 'Null'}
                      {records.contract.isDemoAuthorized ? ' (DEMO)' : ''}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[#64748B]">Not awarded yet (Null)</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
                <p className="font-semibold text-[#0F172A]">Cardano Escrow Evidence</p>
                {records.escrow ? (
                  <div className="mt-2 space-y-1 text-[#64748B]">
                    <p>
                      Status: <strong className="text-[#0F172A]">{records.escrow.status}</strong> · Op:{' '}
                      {records.escrow.operationState ?? 'Null'} ·{' '}
                      <strong className="text-[#059669]">
                        {records.escrow.amountAdaDisplay}
                      </strong>
                    </p>
                    <p className="font-mono break-all">
                      Lock Tx: {records.escrow.lockTxId ?? 'Null'} · Release Tx:{' '}
                      {records.escrow.releaseTxId ?? 'Null'}
                      {records.escrow.explorerUrl && (
                        <a
                          href={records.escrow.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-2 inline-flex items-center gap-1 font-sans font-semibold text-[#2563EB] hover:underline"
                        >
                          Explorer
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-[#64748B]">Not initialized (Null)</p>
                )}
              </div>
            </div>
          </>
        )}

        {/* Paginated Audit Events */}
        {eventsPage && (
          <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0F172A]">
                Paginated Audit Events (offset {eventsPage.offset}, limit{' '}
                {eventsPage.limit})
              </h3>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!eventsPage.hasPrevPage || isLoading}
                  onClick={onPrevEventsPage}
                  leftIcon={<ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!eventsPage.hasNextPage || isLoading}
                  onClick={onNextEventsPage}
                  rightIcon={<ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Next
                </Button>
              </div>
            </div>

            {eventsPage.items.length === 0 ? (
              <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#64748B]">
                No audit events returned for this page.
              </p>
            ) : (
              <ol className="space-y-2">
                {eventsPage.items.map((ev) => {
                  const outcomeMeta = OUTCOME_BADGE[ev.outcome]
                  return (
                    <li
                      key={ev.eventId}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={outcomeMeta.variant} size="sm">
                            {outcomeMeta.label}
                          </Badge>
                          <span className="font-semibold text-[#0F172A]">
                            {ev.eventType}
                          </span>
                          {ev.reference && (
                            <span className="font-mono text-[#64748B]">
                              {ev.reference}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#64748B]">
                          {formatDateTime(ev.timestamp)}
                        </span>
                      </div>
                      <p className="mt-1 text-[#0F172A]">{ev.description}</p>
                      {(ev.txHash || ev.explorerUrl) && (
                        <p className="mt-1 font-mono text-[11px] text-[#64748B]">
                          Tx: {ev.txHash ?? '—'}
                          {ev.explorerUrl && (
                            <a
                              href={ev.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="ml-2 inline-flex items-center gap-1 font-sans font-semibold text-[#2563EB] hover:underline"
                            >
                              Explorer
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                        </p>
                      )}
                    </li>
                  )
                })}
              </ol>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

import { ArrowLeft, Scale, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AwardConfirmationModal } from '../../components/buyer/evaluation/AwardConfirmationModal'
import { BackendContractAwardCard } from '../../components/buyer/evaluation/BackendContractAwardCard'
import { EvaluationAuditTimeline } from '../../components/buyer/evaluation/EvaluationAuditTimeline'
import { RecommendedSupplierCard } from '../../components/buyer/evaluation/RecommendedSupplierCard'
import { SupplierEvaluationTable } from '../../components/buyer/evaluation/SupplierEvaluationTable'
import { SupplierRanking } from '../../components/buyer/evaluation/SupplierRanking'
import { TenderVerificationCard } from '../../components/buyer/verification/TenderVerificationCard'
import { BackendEscrowPanel } from '../../components/escrow/BackendEscrowPanel'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, CardHeader, CardTitle, EmptyState, Spinner } from '../../components/ui'
import { getBuyerTenderEvaluationRoute, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useContractAward } from '../../hooks/useContractAward'
import { useContractEscrow } from '../../hooks/useContractEscrow'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenderEvaluation } from '../../hooks/useTenderEvaluation'
import { useTenderVerification } from '../../hooks/useTenderVerification'
import { formatDateTime } from '../../utils/tenderFormatters'

export function EvaluationResultsPage() {
  const { tenderId } = useParams<{ tenderId: string }>()
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const reviewerIdentity = isIntegrationMode
    ? `${user?.fullName ?? 'Buyer Officer'} (Integration Mode)`
    : `${user?.fullName ?? 'Buyer Demo Officer'} (Demo Mode)`

  const {
    tenders,
    evaluation,
    backendEvaluation,
    isIntegrationEvaluationDisabled,
    isLoading,
    refresh,
  } = useTenderEvaluation(tenderId, reviewerIdentity)
  const selectedTender = tenders.find((t) => t.id === tenderId) ?? null
  const {
    summary: verificationSummary,
    isVerificationEndpointEnabled,
    isLoadingStatus: verificationLoading,
    statusError: verificationStatusError,
    isMutating: isRunningVerification,
    actionError: verificationActionError,
    verificationNotice,
    reloadStatus: reloadVerificationStatus,
    triggerVerification,
    simulateDemoStep: simulateVerificationDemoStep,
  } = useTenderVerification({
    tender: selectedTender,
    evaluation,
    expectedEvaluationId:
      backendEvaluation?.evaluationId ?? evaluation?.evaluationId ?? null,
    expectedFrozenBidSet:
      backendEvaluation?.frozenBidSet ??
      evaluation?.frozenBidSet ??
      selectedTender?.frozenBidSet ??
      null,
  })
  const {
    isAwardEndpointEnabled,
    isLoadingContract,
    contractStatusError,
    backendContract,
    awardReadiness,
    isAwarding,
    awardError,
    awardNotice,
    reloadTenderContract,
    confirmBackendAward,
    confirmAward,
  } = useContractAward({
    tenderId,
    evaluation: backendEvaluation,
    verification: verificationSummary,
  })
  const {
    summary: backendEscrowSummary,
    isEscrowEndpointEnabled,
    isLoadingStatus: escrowStatusLoading,
    statusError: escrowStatusError,
    isMutating: isEscrowMutating,
    actionError: escrowActionError,
    escrowNotice,
    reloadEscrowStatus,
    executeEscrowAction,
  } = useContractEscrow({
    contractId: backendContract?.contractId ?? null,
    tenderId: tenderId ?? null,
    contractValueMinor: backendContract?.contractValueMinor ?? null,
  })
  const [awardModalOpen, setAwardModalOpen] = useState(false)

  const handleConfirmAward = async () => {
    if (!evaluation?.recommendedQuotationId) return
    await confirmAward(
      evaluation.tenderId,
      evaluation.recommendedQuotationId,
      user?.fullName ?? 'Buyer Demo Officer',
    )
    setAwardModalOpen(false)
    await refresh()
  }

  const handleConfirmBackendAward = async (terms?: string | null) => {
    const created = await confirmBackendAward(terms)
    if (created) {
      setAwardModalOpen(false)
    }
  }

  return (
    <DashboardLayout
      title={
        evaluation
          ? `Evaluation Results · ${evaluation.tenderReference}`
          : 'Evaluation Results'
      }
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Tender Evaluation', href: ROUTES.BUYER_EVALUATION },
        { label: evaluation?.tenderReference ?? 'Results' },
      ]}
      actions={
        tenderId && (
          <Link to={getBuyerTenderEvaluationRoute(tenderId)}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Evaluation Workspace
            </Button>
          </Link>
        )
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading evaluation results" />
            <p className="text-sm text-[#64748B]">
              Loading evaluation integrity summary...
            </p>
          </div>
        </Card>
      ) : isIntegrationEvaluationDisabled ? (
        <EmptyState
          icon={Scale}
          title="Evaluation Results Pending Backend Confirmation"
          description="Proposed tender evaluation endpoints remain disabled by default (VITE_ENABLE_TENDER_EVALUATION=false), and authoritative award & Cardano escrow APIs await backend confirmation."
          action={
            <Link to={ROUTES.BUYER_EVALUATION}>
              <Button variant="primary" size="sm">
                Return to Tender Evaluation
              </Button>
            </Link>
          }
        />
      ) : !evaluation ||
        evaluation.isPreDeadlineLocked ||
        evaluation.status === 'FAILED' ||
        evaluation.consideredCount === 0 ? (
        <EmptyState
          icon={Scale}
          title={
            !evaluation
              ? 'Evaluation results not found'
              : evaluation.status === 'FAILED'
                ? 'Backend evaluation failed'
                : evaluation.consideredCount === 0 && !evaluation.isPreDeadlineLocked
                  ? 'Tender closed with 0 accepted bids'
                  : 'Evaluation locked until tender closure completes'
          }
          description={
            !evaluation
              ? 'Select a closed tender from Tender Evaluation.'
              : evaluation.status === 'FAILED'
                ? 'The backend evaluation run entered FAILED status. Return to Tender Evaluation to inspect details or retry.'
                : evaluation.consideredCount === 0 && !evaluation.isPreDeadlineLocked
                  ? 'Empty tenders closed with zero accepted bids do not produce winner evaluation results.'
                  : 'Complete tender closure after the submission deadline before viewing evaluation results.'
          }
          action={
            <Link to={ROUTES.BUYER_EVALUATION}>
              <Button variant="primary" size="sm">
                Open Tender Evaluation
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Evaluation Integrity Summary */}
          <Card variant="default" padding="md">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <CardHeader className="mb-0">
                <CardTitle>Evaluation Integrity &amp; Record Summary</CardTitle>
              </CardHeader>
              <Badge variant="amber" size="sm">
                {evaluation.isSimulated
                  ? 'Trusted Demo Evaluator (Not ZK Proven)'
                  : 'Backend Evaluation (Midnight ZK Pending)'}
              </Badge>
            </div>

            <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-[#64748B]">Evaluation Method</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {evaluation.evaluationMethod}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Rule Commitment</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">
                  {evaluation.ruleCommitmentLabel}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Submissions Considered</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {evaluation.consideredCount} of{' '}
                  {evaluation.totalSubmissionsCount} ({evaluation.excludedSubmissions.length}{' '}
                  excluded)
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Reviewer &amp; Timestamp</dt>
                <dd className="mt-0.5 font-medium text-[#0F172A]">
                  {evaluation.reviewerIdentity} ·{' '}
                  {formatDateTime(evaluation.evaluatedAt)}
                </dd>
              </div>
            </dl>

            {evaluation.excludedSubmissions.length > 0 && (
              <div className="mt-3 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
                <strong>Excluded Submissions:</strong>{' '}
                {evaluation.excludedSubmissions
                  .map((e) => `${e.quotationReference} (${e.reason})`)
                  .join(' · ')}
              </div>
            )}

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-[#2563EB]">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                All valid non-withdrawn submissions are included automatically.
                This frontend engine computes trusted demonstration rankings and
                does not claim Midnight zero-knowledge proof of winner
                selection.
              </span>
            </div>
          </Card>

          {evaluation.noEligibleBids ? (
            <Card variant="default" padding="md" className="border-red-200 bg-red-50/70">
              <p className="text-sm font-bold text-[#0F172A]">
                No Eligible Bids — No Winner Selected
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                All accepted submissions were disqualified against mandatory evaluation criteria. Review disqualification reasons below.
              </p>
            </Card>
          ) : (
            evaluation.recommendedQuotationId && (
              <RecommendedSupplierCard
                evaluation={evaluation}
                midnightStatusLabel={verificationSummary?.statusSummaryLabel}
                isIntegrationMode={isIntegrationMode}
                canConfirmIntegrationAward={awardReadiness.canAward}
                integrationAwardLabel={
                  awardReadiness.alreadyAwarded
                    ? `Awarded (${backendContract?.reference ?? 'Recorded'})`
                    : awardReadiness.canAward
                      ? 'Review & Confirm Contract Award'
                      : 'Award & Escrow (Pending Verification / Flag)'
                }
                onReviewAward={() => setAwardModalOpen(true)}
              />
            )
          )}

          {isIntegrationMode && (
            <>
              <BackendContractAwardCard
                tenderId={tenderId ?? null}
                contract={backendContract}
                readiness={awardReadiness}
                isEndpointEnabled={isAwardEndpointEnabled}
                isLoading={isLoadingContract}
                isAwarding={isAwarding}
                statusError={contractStatusError}
                actionError={awardError}
                notice={awardNotice}
                onRefreshContract={() => void reloadTenderContract()}
                onOpenAwardConfirm={() => setAwardModalOpen(true)}
              />
              <BackendEscrowPanel
                contractId={backendContract?.contractId ?? null}
                contractValueLkr={backendContract?.contractValueLkr ?? null}
                summary={backendEscrowSummary}
                isIntegrationMode={isIntegrationMode}
                isEndpointEnabled={isEscrowEndpointEnabled}
                isLoadingStatus={escrowStatusLoading}
                isMutating={isEscrowMutating}
                statusError={escrowStatusError}
                actionError={escrowActionError}
                notice={escrowNotice}
                onRefreshStatus={() => void reloadEscrowStatus()}
                onExecuteAction={(op, ack) =>
                  void executeEscrowAction(op, ack)
                }
              />
            </>
          )}

          <TenderVerificationCard
            tender={selectedTender}
            summary={verificationSummary}
            expectedEvaluationId={
              backendEvaluation?.evaluationId ?? evaluation.evaluationId ?? null
            }
            expectedFrozenBidSet={
              backendEvaluation?.frozenBidSet ??
              evaluation.frozenBidSet ??
              selectedTender?.frozenBidSet ??
              null
            }
            isIntegrationMode={isIntegrationMode}
            isEndpointEnabled={isVerificationEndpointEnabled}
            isLoadingStatus={verificationLoading}
            isRunningVerification={isRunningVerification}
            statusError={verificationStatusError}
            actionError={verificationActionError}
            notice={verificationNotice}
            onRefreshStatus={() => void reloadVerificationStatus()}
            onTriggerVerification={(expected) =>
              void triggerVerification(expected)
            }
            onSimulateDemoStep={simulateVerificationDemoStep}
          />

          <SupplierEvaluationTable
            rows={evaluation.rows}
            isSimulated={evaluation.isSimulated}
          />

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <SupplierRanking
                rows={evaluation.rows}
                hasTie={evaluation.hasTieRequiringResolution}
                tieResolutionNote={evaluation.tieResolutionNote}
              />
            </div>
            <div className="lg:col-span-6">
              <EvaluationAuditTimeline events={evaluation.auditTrail} />
            </div>
          </div>

          <AwardConfirmationModal
            isOpen={awardModalOpen}
            evaluation={evaluation}
            isIntegrationMode={isIntegrationMode}
            readiness={awardReadiness}
            isAwarding={isAwarding}
            error={awardError}
            onClose={() => setAwardModalOpen(false)}
            onConfirmAward={handleConfirmAward}
            onConfirmBackendAward={handleConfirmBackendAward}
          />
        </div>
      )}
    </DashboardLayout>
  )
}

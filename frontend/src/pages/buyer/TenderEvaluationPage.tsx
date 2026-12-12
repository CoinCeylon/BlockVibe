import { AlertCircle, ArrowRight, ClipboardCheck, Inbox, Lock, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AwardConfirmationModal } from '../../components/buyer/evaluation/AwardConfirmationModal'
import { BackendContractAwardCard } from '../../components/buyer/evaluation/BackendContractAwardCard'
import { BackendEvaluationPanel } from '../../components/buyer/evaluation/BackendEvaluationPanel'
import { EvaluationAuditTimeline } from '../../components/buyer/evaluation/EvaluationAuditTimeline'
import { EvaluationReadiness } from '../../components/buyer/evaluation/EvaluationReadiness'
import { EvaluationRulesCard } from '../../components/buyer/evaluation/EvaluationRulesCard'
import { EvaluationStats } from '../../components/buyer/evaluation/EvaluationStats'
import { RecommendedSupplierCard } from '../../components/buyer/evaluation/RecommendedSupplierCard'
import { SupplierEvaluationTable } from '../../components/buyer/evaluation/SupplierEvaluationTable'
import { SupplierRanking } from '../../components/buyer/evaluation/SupplierRanking'
import { TenderClosureCard } from '../../components/buyer/tenders/TenderClosureCard'
import { TenderVerificationCard } from '../../components/buyer/verification/TenderVerificationCard'
import { BackendEscrowPanel } from '../../components/escrow/BackendEscrowPanel'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Select, Spinner } from '../../components/ui'
import {
  getBuyerEvaluationResultsRoute,
  getBuyerTenderDetailsRoute,
  getBuyerTenderEvaluationRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useContractAward } from '../../hooks/useContractAward'
import { useContractEscrow } from '../../hooks/useContractEscrow'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenderClosure } from '../../hooks/useTenderClosure'
import { useTenderEvaluation } from '../../hooks/useTenderEvaluation'
import { useTenderVerification } from '../../hooks/useTenderVerification'

export function TenderEvaluationPage() {
  const { tenderId } = useParams<{ tenderId: string }>()
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const navigate = useNavigate()

  const reviewerIdentity = isIntegrationMode
    ? `${user?.fullName ?? 'Buyer Officer'} (Integration Mode)`
    : `${user?.fullName ?? 'Buyer Demo Officer'} (Demo Mode)`
  const requestedTenderId = isIntegrationMode
    ? tenderId
    : (tenderId ?? 'tender-ft-2026-001')

  const {
    tenders,
    quotations,
    evaluation,
    backendEvaluation,
    isEvaluationEndpointEnabled,
    isLoading,
    isLoadingBackendEvaluation,
    backendStatusError,
    evaluationNotice,
    isMutating,
    error,
    refresh,
    reloadBackendEvaluation,
    runBackendEvaluation,
    runEvaluationLog,
    finalizeDemoReviews,
  } = useTenderEvaluation(requestedTenderId, reviewerIdentity)

  const activeTenderId = requestedTenderId ?? tenders[0]?.id ?? ''
  const selectedTender = tenders.find((t) => t.id === activeTenderId) ?? null
  const {
    summary: closureSummary,
    isLoadingStatus: closureLoading,
    statusError: closureStatusError,
    isProcessing: isClosingDemo,
    actionError: closureActionError,
    closeNotice: closureNotice,
    reloadStatus: reloadClosureStatus,
    closeTender,
    resetDemoClosure,
  } = useTenderClosure(selectedTender, {
    quotations,
    onClosureChanged: refresh,
  })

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
      closureSummary?.frozenBidSetCommitment ??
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
    tenderId: activeTenderId || undefined,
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
    tenderId: activeTenderId || null,
    contractValueMinor: backendContract?.contractValueMinor ?? null,
  })
  const [awardModalOpen, setAwardModalOpen] = useState(false)

  const tenderOptions = tenders
    .filter((t) => t.status !== 'Draft')
    .map((t) => ({
      value: t.id,
      label: `${t.reference} — ${t.title} (${t.status})`,
    }))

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
          ? `Tender Evaluation · ${evaluation.tenderReference}`
          : 'Tender Evaluation'
      }
      subtitle="Deterministic Lowest Qualified Price demonstration engine with readiness gates and contract award confirmation."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Tender Evaluation' },
      ]}
      actions={
        evaluation &&
        !evaluation.isPreDeadlineLocked &&
        evaluation.consideredCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {!isIntegrationMode && (
              <Button
                variant="outline"
                size="sm"
                isLoading={isMutating}
                onClick={() => void runEvaluationLog()}
                leftIcon={
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                }
              >
                Record Audit Snapshot
              </Button>
            )}
            <Link to={getBuyerEvaluationResultsRoute(evaluation.tenderId)}>
              <Button
                variant="secondary"
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Evaluation Results Summary
              </Button>
            </Link>
          </div>
        )
      }
    >
      <div className="space-y-6">
        <Card variant="default" padding="md">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="w-full max-w-xl">
              <Select
                label="Select Published Tender to Evaluate"
                options={tenderOptions}
                value={activeTenderId}
                onChange={(e) =>
                  navigate(getBuyerTenderEvaluationRoute(e.target.value))
                }
              />
            </div>
            <Badge variant="amber" size="md">
              {isIntegrationMode
                ? isEvaluationEndpointEnabled
                  ? 'Backend Evaluation Policy (lowest_price_eligible · draft-1)'
                  : 'Proposed Evaluation Policy (draft-1 · Flag Disabled)'
                : 'Simulated Demo Evaluation (Not Midnight ZK Proven)'}
            </Badge>
          </div>
        </Card>

        {error && !isIntegrationMode && (
          <div
            role="alert"
            className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <Card variant="default" padding="lg">
            <div className="flex flex-col items-center justify-center gap-3 py-12">
              <Spinner size="lg" label="Running deterministic evaluation" />
              <p className="text-sm text-[#64748B]">
                Evaluating tender requirements, verifications and integrity...
              </p>
            </div>
          </Card>
        ) : isIntegrationMode ? (
          <div className="space-y-6">
            <BackendEvaluationPanel
              tender={selectedTender}
              summary={backendEvaluation}
              midnightStatusLabel={verificationSummary?.statusSummaryLabel}
              frozenBidSetCommitment={
                closureSummary?.frozenBidSetCommitment ??
                selectedTender?.frozenBidSet ??
                null
              }
              isEndpointEnabled={isEvaluationEndpointEnabled}
              isLoadingStatus={isLoadingBackendEvaluation}
              isRunningEvaluation={isMutating}
              statusError={backendStatusError}
              actionError={error}
              notice={evaluationNotice}
              onRefreshStatus={() => void reloadBackendEvaluation(selectedTender)}
              onRunEvaluation={(frozenBidSet) =>
                void runBackendEvaluation(frozenBidSet)
              }
            />

            <TenderVerificationCard
              tender={selectedTender}
              summary={verificationSummary}
              expectedEvaluationId={
                backendEvaluation?.evaluationId ?? evaluation?.evaluationId ?? null
              }
              expectedFrozenBidSet={
                backendEvaluation?.frozenBidSet ??
                closureSummary?.frozenBidSetCommitment ??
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
            />

            <BackendContractAwardCard
              tenderId={activeTenderId || null}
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
              onExecuteAction={(op, ack) => void executeEscrowAction(op, ack)}
            />

            {evaluation && (
              <AwardConfirmationModal
                isOpen={awardModalOpen}
                evaluation={evaluation}
                isIntegrationMode
                readiness={awardReadiness}
                isAwarding={isAwarding}
                error={awardError}
                onClose={() => setAwardModalOpen(false)}
                onConfirmAward={handleConfirmAward}
                onConfirmBackendAward={handleConfirmBackendAward}
              />
            )}

            {evaluation && evaluation.consideredCount > 0 && (
              <>
                <EvaluationStats
                  totalSubmissions={evaluation.totalSubmissionsCount}
                  acceptedCount={evaluation.consideredCount}
                  rows={evaluation.rows}
                />

                {evaluation.noEligibleBids ? (
                  <Card variant="default" padding="md" className="border-red-200 bg-red-50/70">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <Badge variant="red" size="sm">
                          No Eligible Bids · No Winner Selected
                        </Badge>
                        <p className="text-sm font-bold text-[#0F172A]">
                          Zero closed bids met backend eligibility requirements
                        </p>
                        <p className="text-xs text-[#64748B]">
                          Contract award and escrow funding remain disabled because no eligible winner exists.
                        </p>
                      </div>
                      <Button type="button" variant="outline" size="sm" disabled>
                        No Eligible Winner — Award Disabled
                      </Button>
                    </div>
                  </Card>
                ) : (
                  evaluation.recommendedQuotationId && (
                    <RecommendedSupplierCard
                      evaluation={evaluation}
                      midnightStatusLabel={verificationSummary?.statusSummaryLabel}
                      isIntegrationMode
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

                <SupplierEvaluationTable
                  rows={evaluation.rows}
                  isSimulated={evaluation.isSimulated}
                />

                <SupplierRanking
                  rows={evaluation.rows}
                  hasTie={evaluation.hasTieRequiringResolution}
                  tieResolutionNote={evaluation.tieResolutionNote}
                />
              </>
            )}

            {selectedTender && closureSummary && (
              <TenderClosureCard
                tender={selectedTender}
                summary={closureSummary}
                isIntegrationMode={isIntegrationMode}
                isLoadingStatus={closureLoading}
                statusError={closureStatusError}
                isProcessing={isClosingDemo}
                actionError={closureActionError}
                closeNotice={closureNotice}
                showEvaluateShortcut={false}
                onRefreshStatus={() => void reloadClosureStatus()}
              />
            )}
          </div>
        ) : !evaluation ? (
          <EmptyState
            icon={Scale}
            title="Select a tender to evaluate"
            description="Choose a published tender above to inspect its readiness checklist and supplier evaluation."
          />
        ) : evaluation.isPreDeadlineLocked ? (
          <div className="space-y-6">
            <Card variant="dark" padding="lg">
              <div className="flex flex-col items-center py-4 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-[#10B981]">
                  <Lock className="h-6 w-6" aria-hidden="true" />
                </div>
                <Badge variant="darkSurface" size="md">
                  Evaluation Blocked Until Closure Completes
                </Badge>
                <h2 className="mt-3 text-xl font-bold text-white">
                  {evaluation.tenderReference} — {evaluation.tenderTitle}
                </h2>
                <p className="mt-2 max-w-xl text-sm text-slate-300">
                  Tender evaluation cannot run until the submission deadline elapses and buyer tender closure finalizes the bid-set snapshot.
                </p>
                <Link
                  to={getBuyerTenderDetailsRoute(evaluation.tenderId)}
                  className="mt-4"
                >
                  <Button variant="outline" size="sm">
                    Open Tender Details &amp; Closure View
                  </Button>
                </Link>
              </div>
            </Card>

            {selectedTender && closureSummary && (
              <TenderClosureCard
                tender={selectedTender}
                summary={closureSummary}
                isIntegrationMode={isIntegrationMode}
                isLoadingStatus={closureLoading}
                statusError={closureStatusError}
                isProcessing={isClosingDemo}
                actionError={closureActionError}
                closeNotice={closureNotice}
                showEvaluateShortcut={false}
                onRefreshStatus={() => void reloadClosureStatus()}
                onCloseDemo={(outcome) => void closeTender(outcome)}
                onResetDemo={() => void resetDemoClosure()}
              />
            )}
          </div>
        ) : evaluation.consideredCount === 0 ? (
          <div className="space-y-6">
            <EmptyState
              icon={Inbox}
              title="Closed Tender With 0 Accepted Bids"
              description="This tender closed with zero accepted quotations. Winner evaluation and contract award are unavailable for an empty tender."
              action={
                <Link to={getBuyerTenderDetailsRoute(evaluation.tenderId)}>
                  <Button variant="outline" size="sm">
                    Return to Tender Details
                  </Button>
                </Link>
              }
            />
            {selectedTender && closureSummary && (
              <TenderClosureCard
                tender={selectedTender}
                summary={closureSummary}
                isIntegrationMode={isIntegrationMode}
                isLoadingStatus={closureLoading}
                statusError={closureStatusError}
                isProcessing={isClosingDemo}
                actionError={closureActionError}
                closeNotice={closureNotice}
                showEvaluateShortcut={false}
                onRefreshStatus={() => void reloadClosureStatus()}
                onCloseDemo={(outcome) => void closeTender(outcome)}
                onResetDemo={() => void resetDemoClosure()}
              />
            )}
          </div>
        ) : (
          <>
            {tenders.find((t) => t.id === evaluation.tenderId) && (
              <EvaluationRulesCard
                tender={tenders.find((t) => t.id === evaluation.tenderId)!}
                ruleCommitmentLabel={evaluation.ruleCommitmentLabel}
              />
            )}

            <EvaluationReadiness
              readiness={evaluation.readiness}
              isReadyToAward={evaluation.isReadyToAward}
              isBusy={isMutating}
              onFinalizeDemoReviews={() => void finalizeDemoReviews()}
            />

            <EvaluationStats
              totalSubmissions={evaluation.totalSubmissionsCount}
              acceptedCount={evaluation.consideredCount}
              rows={evaluation.rows}
            />

            {evaluation.noEligibleBids ? (
              <Card variant="default" padding="md" className="border-red-200 bg-red-50/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <Badge variant="red" size="sm">
                      No Eligible Bids · No Winner Selected
                    </Badge>
                    <p className="text-sm font-bold text-[#0F172A]">
                      Zero accepted bids met all eligibility &amp; compliance requirements
                    </p>
                    <p className="text-xs text-[#64748B]">
                      All accepted bids failed mandatory evaluation checks or remain disqualified. Contract award and escrow funding remain disabled because no eligible winner exists.
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" disabled>
                    No Winner to Award
                  </Button>
                </div>
              </Card>
            ) : (
              evaluation.recommendedQuotationId && (
                <RecommendedSupplierCard
                  evaluation={evaluation}
                  midnightStatusLabel={verificationSummary?.statusSummaryLabel}
                  isIntegrationMode={isIntegrationMode}
                  onReviewAward={() => setAwardModalOpen(true)}
                />
              )
            )}

            <TenderVerificationCard
              tender={selectedTender}
              summary={verificationSummary}
              expectedEvaluationId={evaluation.evaluationId ?? null}
              expectedFrozenBidSet={
                evaluation.frozenBidSet ?? selectedTender?.frozenBidSet ?? null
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

            <SupplierEvaluationTable rows={evaluation.rows} />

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
              isAwarding={isAwarding}
              error={awardError}
              onClose={() => setAwardModalOpen(false)}
              onConfirmAward={handleConfirmAward}
            />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

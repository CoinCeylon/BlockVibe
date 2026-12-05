import { AlertCircle, ArrowRight, ClipboardCheck, Lock, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AwardConfirmationModal } from '../../components/buyer/evaluation/AwardConfirmationModal'
import { EvaluationAuditTimeline } from '../../components/buyer/evaluation/EvaluationAuditTimeline'
import { EvaluationReadiness } from '../../components/buyer/evaluation/EvaluationReadiness'
import { EvaluationRulesCard } from '../../components/buyer/evaluation/EvaluationRulesCard'
import { EvaluationStats } from '../../components/buyer/evaluation/EvaluationStats'
import { RecommendedSupplierCard } from '../../components/buyer/evaluation/RecommendedSupplierCard'
import { SupplierEvaluationTable } from '../../components/buyer/evaluation/SupplierEvaluationTable'
import { SupplierRanking } from '../../components/buyer/evaluation/SupplierRanking'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Select, Spinner } from '../../components/ui'
import {
  getBuyerEvaluationResultsRoute,
  getBuyerTenderEvaluationRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useContractAward } from '../../hooks/useContractAward'
import { useTenderEvaluation } from '../../hooks/useTenderEvaluation'

export function TenderEvaluationPage() {
  const { tenderId } = useParams<{ tenderId: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const reviewerIdentity = `${user?.fullName ?? 'Buyer Demo Officer'} (Demo Mode)`
  const activeTenderId = tenderId ?? 'tender-ft-2026-001'

  const {
    tenders,
    evaluation,
    isLoading,
    isMutating,
    error,
    refresh,
    runEvaluationLog,
    finalizeDemoReviews,
    simulateDeadlineClose,
  } = useTenderEvaluation(activeTenderId, reviewerIdentity)

  const { isAwarding, awardError, confirmAward } = useContractAward()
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
        !evaluation.isPreDeadlineLocked && (
          <div className="flex flex-wrap items-center gap-2">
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
              Deterministic Demo Evaluation (Not Midnight ZK Proven)
            </Badge>
          </div>
        </Card>

        {error && (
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
        ) : !evaluation ? (
          <EmptyState
            icon={Scale}
            title="Select a tender to evaluate"
            description="Choose a published tender above to inspect its readiness checklist and supplier evaluation."
          />
        ) : evaluation.isPreDeadlineLocked ? (
          <Card variant="dark" padding="lg">
            <div className="flex flex-col items-center py-6 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-[#10B981]">
                <Lock className="h-6 w-6" aria-hidden="true" />
              </div>
              <Badge variant="darkSurface" size="md">
                Evaluation Blocked Before Deadline
              </Badge>
              <h2 className="mt-3 text-xl font-bold text-white">
                {evaluation.tenderReference} — {evaluation.tenderTitle} Is Still
                Open
              </h2>
              <p className="mt-2 max-w-xl text-sm text-slate-300">
                Tender evaluation is unavailable before the submission deadline.
                All sealed submissions remain confidential until the tender
                closes.
              </p>
              <Button
                variant="primary"
                size="md"
                className="mt-6"
                isLoading={isMutating}
                onClick={() => void simulateDeadlineClose()}
              >
                Demo: Simulate Deadline Close to Run Evaluation
              </Button>
            </div>
          </Card>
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
              rows={evaluation.rows}
            />

            {evaluation.recommendedQuotationId && (
              <RecommendedSupplierCard
                evaluation={evaluation}
                onReviewAward={() => setAwardModalOpen(true)}
              />
            )}

            <SupplierEvaluationTable rows={evaluation.rows} />

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <SupplierRanking
                  rows={evaluation.rows}
                  hasTie={evaluation.hasTieRequiringResolution}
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

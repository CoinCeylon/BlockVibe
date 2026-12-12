import { ArrowRight, Award, CheckCircle2, ShieldAlert, Vault } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import type { TenderEvaluationResult } from '../../../types/evaluation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'

export interface RecommendedSupplierCardProps {
  evaluation: TenderEvaluationResult
  midnightStatusLabel?: string | null
  isIntegrationMode?: boolean
  canConfirmIntegrationAward?: boolean
  integrationAwardLabel?: string | null
  onReviewAward: () => void
}

export function RecommendedSupplierCard({
  evaluation,
  midnightStatusLabel,
  isIntegrationMode = false,
  canConfirmIntegrationAward = false,
  integrationAwardLabel,
  onReviewAward,
}: RecommendedSupplierCardProps) {
  const recommendedRow = evaluation.rows.find(
    (r) => r.quotationId === evaluation.recommendedQuotationId,
  )

  const hasNoEligibleWinner =
    Boolean(evaluation.noEligibleBids) ||
    !evaluation.recommendedQuotationId ||
    evaluation.status === 'NO_ELIGIBLE_BID' ||
    evaluation.status === 'NO_BIDS' ||
    evaluation.status === 'FAILED'

  if (!recommendedRow || hasNoEligibleWinner) {
    return null
  }

  const midnightStatus =
    midnightStatusLabel ??
    evaluation.midnightVerificationStatus ??
    'Not Verified (Pending Midnight)'

  return (
    <Card
      variant="dark"
      padding="lg"
      className="border-emerald-500/30 bg-[#0F172A] text-white"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="darkSurface"
              size="md"
              icon={<Award className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {evaluation.isAwarded
                ? 'Contract Awarded (Demo Simulation)'
                : 'Recommended Winner (Unverified · Rank #1)'}
            </Badge>
            <Badge variant="amber" size="sm">
              Midnight ZK: {midnightStatus}
            </Badge>
            <Badge variant="navy" size="sm" className="border-slate-700">
              {evaluation.evaluationMethod}
              {evaluation.algorithmVersion ? ` · ${evaluation.algorithmVersion}` : ''}
            </Badge>
            {evaluation.isSimulated !== false && (
              <Badge variant="amber" size="sm">
                Simulated Demo Result
              </Badge>
            )}
          </div>

          <h2 className="text-2xl font-bold text-white">
            {recommendedRow.supplierName}
          </h2>
          <p className="text-xs text-slate-300">
            Tender{' '}
            <span className="font-mono font-semibold text-[#10B981]">
              {evaluation.tenderReference}
            </span>{' '}
            · Quotation{' '}
            <span className="font-mono font-semibold text-white">
              {recommendedRow.quotationReference}
            </span>
            {typeof recommendedRow.submissionSequence === 'number'
              ? ` · Accepted Sequence #${recommendedRow.submissionSequence}`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#020617]/80 px-5 py-3 text-right">
          <p className="text-[11px] font-medium text-slate-400">
            Recommended Contract Value
          </p>
          <p className="mt-0.5 text-2xl font-bold text-[#10B981]">
            {formatLkr(recommendedRow.quotedAmountLkr)}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 border-t border-slate-800 pt-4 text-xs text-slate-300 sm:grid-cols-2">
        <div className="flex items-start gap-2">
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
            aria-hidden="true"
          />
          <span>
            <strong>Deterministic Evaluation Outcome:</strong> Lowest total price among all eligible bids
            {recommendedRow.tieBreakApplied &&
            typeof recommendedRow.submissionSequence === 'number'
              ? ` (equal-price tie broken by earliest accepted sequence #${recommendedRow.submissionSequence})`
              : ''}
            .
          </span>
        </div>
        <div className="flex items-start gap-2">
          <ShieldAlert
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
            aria-hidden="true"
          />
          <span>
            <strong>Midnight Verification Status:</strong> {midnightStatus}. Evaluation ranking does not imply cryptographic proof or verified winner status until genuine Midnight verification succeeds.
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
        <p className="text-[11px] text-slate-400">
          {isIntegrationMode
            ? 'Contract award and Cardano escrow mutations remain disabled until backend & blockchain APIs are confirmed.'
            : 'Demo Mode: award and escrow transitions update local demo state only; no real Midnight proof or Cardano transaction is executed.'}
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          {isIntegrationMode ? (
            <Button
              type="button"
              variant={canConfirmIntegrationAward ? 'primary' : 'outline'}
              size="md"
              disabled={!canConfirmIntegrationAward}
              onClick={canConfirmIntegrationAward ? onReviewAward : undefined}
              title={
                canConfirmIntegrationAward
                  ? 'Open explicit contract award confirmation dialog'
                  : 'Contract award and escrow APIs remain disabled until flag and verification prerequisites are satisfied.'
              }
            >
              {integrationAwardLabel ?? 'Award & Escrow (Pending API)'}
            </Button>
          ) : evaluation.isAwarded ? (
            <Link to={ROUTES.BUYER_ESCROW}>
              <Button
                variant="primary"
                size="md"
                leftIcon={<Vault className="h-4 w-4" aria-hidden="true" />}
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Open Payment Escrow (Demo Simulation)
              </Button>
            </Link>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              disabled={!evaluation.isReadyToAward}
              onClick={onReviewAward}
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Review Award (Demo Simulation)
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

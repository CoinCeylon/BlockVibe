import { ArrowRight, Award, CheckCircle2, Vault } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import type { TenderEvaluationResult } from '../../../types/evaluation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'

export interface RecommendedSupplierCardProps {
  evaluation: TenderEvaluationResult
  onReviewAward: () => void
}

export function RecommendedSupplierCard({
  evaluation,
  onReviewAward,
}: RecommendedSupplierCardProps) {
  const recommendedRow = evaluation.rows.find(
    (r) => r.quotationId === evaluation.recommendedQuotationId,
  )

  if (!recommendedRow) {
    return null
  }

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
                ? 'Contract Awarded (Demo)'
                : 'Recommended Supplier · Rank #1'}
            </Badge>
            <Badge variant="navy" size="sm" className="border-slate-700">
              {evaluation.evaluationMethod}
            </Badge>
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
            <strong>Qualification Summary:</strong> Satisfied quantity, budget,
            warranty, delivery, document review, eligibility verification and
            local integrity checks.
          </span>
        </div>
        <div className="flex items-start gap-2">
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
            aria-hidden="true"
          />
          <span>
            <strong>Selection Reason:</strong> Lowest total price among all
            qualified suppliers under the committed {evaluation.evaluationMethod}{' '}
            rule.
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-4">
        {evaluation.isAwarded ? (
          <Link to={ROUTES.BUYER_ESCROW}>
            <Button
              variant="primary"
              size="md"
              leftIcon={<Vault className="h-4 w-4" aria-hidden="true" />}
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Proceed to Payment Escrow (Phase 8)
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
            Review Award
          </Button>
        )}
      </div>
    </Card>
  )
}

import { AlertCircle, Award } from 'lucide-react'
import type { TenderEvaluationResult } from '../../../types/evaluation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Button, Modal } from '../../ui'

export interface AwardConfirmationModalProps {
  isOpen: boolean
  evaluation: TenderEvaluationResult
  isAwarding: boolean
  error: string | null
  onClose: () => void
  onConfirmAward: () => Promise<void>
}

export function AwardConfirmationModal({
  isOpen,
  evaluation,
  isAwarding,
  error,
  onClose,
  onConfirmAward,
}: AwardConfirmationModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Confirm Contract Award (Demo Workflow)"
      description="Records the tender award in the shared procurement store and updates buyer and supplier portals."
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            isLoading={isAwarding}
            onClick={() => void onConfirmAward()}
            leftIcon={<Award className="h-4 w-4" aria-hidden="true" />}
          >
            Confirm Contract Award
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm text-[#64748B]">
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
          <dl className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <dt className="text-[#64748B]">Tender</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {evaluation.tenderReference} — {evaluation.tenderTitle}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Recommended Winner (Unverified)</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {evaluation.recommendedSupplierName}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Contract Value</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#059669]">
                {evaluation.recommendedAmountLkr
                  ? formatLkr(evaluation.recommendedAmountLkr)
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Selection Method</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {evaluation.evaluationMethod}
              </dd>
            </div>
          </dl>
        </div>

        <p className="text-xs leading-relaxed">
          Confirming in Demo Mode sets tender status to <strong>Awarded</strong>, marks the
          winning quotation as <strong>Awarded</strong>, updates competing
          eligible bids to <strong>Not Selected</strong>, and unlocks local
          demo contract &amp; escrow previews. Midnight ZK proof verification and
          real Cardano blockchain payments are NOT executed here.
        </p>
      </div>
    </Modal>
  )
}

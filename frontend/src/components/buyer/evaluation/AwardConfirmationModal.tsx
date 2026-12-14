import { AlertCircle, AlertTriangle, Award } from 'lucide-react'
import { useState } from 'react'
import type { ContractAwardReadiness } from '../../../types/contract'
import type { TenderEvaluationResult } from '../../../types/evaluation'
import {
  DEMO_ESCROW_AMOUNT_ADA,
  DEMO_ESCROW_NETWORK_LABEL,
} from '../../../utils/contractAward'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Modal } from '../../ui'

export interface AwardConfirmationModalProps {
  isOpen: boolean
  evaluation: TenderEvaluationResult
  isIntegrationMode?: boolean
  readiness?: ContractAwardReadiness | null
  isAwarding: boolean
  error: string | null
  onClose: () => void
  onConfirmAward: () => Promise<void>
  onConfirmBackendAward?: (terms?: string | null) => Promise<void>
}

export function AwardConfirmationModal({
  isOpen,
  evaluation,
  isIntegrationMode = false,
  readiness,
  isAwarding,
  error,
  onClose,
  onConfirmAward,
  onConfirmBackendAward,
}: AwardConfirmationModalProps) {
  const [terms, setTerms] = useState('')
  const [explicitlyConfirmed, setExplicitlyConfirmed] = useState(false)

  const handleClose = () => {
    setTerms('')
    setExplicitlyConfirmed(false)
    onClose()
  }

  const handleSubmit = async () => {
    if (isIntegrationMode) {
      if (!explicitlyConfirmed || !onConfirmBackendAward) return
      await onConfirmBackendAward(terms.trim() ? terms.trim() : null)
      setTerms('')
      setExplicitlyConfirmed(false)
      return
    }
    await onConfirmAward()
  }

  const canConfirm = isIntegrationMode
    ? Boolean(readiness?.canAward && explicitlyConfirmed && !isAwarding)
    : !isAwarding

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        isIntegrationMode
          ? 'Confirm Contract Award (Authoritative Winner)'
          : 'Confirm Contract Award (Demo Workflow)'
      }
      description={
        isIntegrationMode
          ? 'Submits an explicit award bound to the authoritative evaluation_id and winner_quotation_id.'
          : 'Records the tender award in the shared procurement store and updates buyer and supplier portals.'
      }
      size="md"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!canConfirm}
            isLoading={isAwarding}
            onClick={() => void handleSubmit()}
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

        {isIntegrationMode && readiness?.isDemoAuthorizationOnly && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <span>
              <strong>DEMO Authorization Prerequisite:</strong> This award is
              authorized by backend DEMO verification only—not a genuine
              Midnight zero-knowledge proof.
            </span>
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
              <dt className="text-[#64748B]">
                {isIntegrationMode
                  ? 'Authoritative Winner (Immutable)'
                  : 'Recommended Winner (Unverified)'}
              </dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {isIntegrationMode
                  ? (readiness?.expectedWinnerQuotationId ??
                    evaluation.recommendedQuotationId ??
                    '—')
                  : evaluation.recommendedSupplierName}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Contract Value (LKR)</dt>
              <dd className="mt-0.5 text-sm font-bold text-[#059669]">
                {evaluation.recommendedAmountLkr
                  ? formatLkr(evaluation.recommendedAmountLkr)
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Escrow Reference (Separate)</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {DEMO_ESCROW_AMOUNT_ADA} ADA on {DEMO_ESCROW_NETWORK_LABEL}
              </dd>
            </div>
            {isIntegrationMode && readiness && (
              <>
                <div>
                  <dt className="text-[#64748B]">Authoritative Evaluation ID</dt>
                  <dd className="mt-0.5 font-mono text-[11px] break-all text-[#0F172A]">
                    {readiness.expectedEvaluationId ?? '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Verification Authorization</dt>
                  <dd className="mt-0.5">
                    <Badge
                      variant={
                        readiness.isDemoAuthorizationOnly ? 'amber' : 'emerald'
                      }
                      size="sm"
                    >
                      {readiness.authorizationSourceLabel}
                    </Badge>
                  </dd>
                </div>
              </>
            )}
          </dl>
        </div>

        {isIntegrationMode ? (
          <div className="space-y-3">
            <div>
              <label
                htmlFor="award-contract-terms"
                className="mb-1 block text-xs font-semibold text-[#0F172A]"
              >
                Contract Terms (Optional)
              </label>
              <textarea
                id="award-contract-terms"
                rows={3}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                placeholder="Optional delivery milestones, warranty notes, or settlement instructions..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#059669] focus:outline-none"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
              <input
                type="checkbox"
                checked={explicitlyConfirmed}
                onChange={(e) => setExplicitlyConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] text-[#059669] focus:ring-[#059669]"
              />
              <span>
                I explicitly confirm awarding this contract to the authoritative
                ranked winner above (manual winner replacement is prohibited).
              </span>
            </label>
          </div>
        ) : (
          <p className="text-xs leading-relaxed">
            Confirming in Demo Mode sets tender status to <strong>Awarded</strong>, marks the
            winning quotation as <strong>Awarded</strong>, updates competing
            eligible bids to <strong>Not Selected</strong>, and unlocks local
            demo contract &amp; escrow previews. Midnight ZK proof verification and
            real Cardano blockchain payments are NOT executed here.
          </p>
        )}
      </div>
    </Modal>
  )
}

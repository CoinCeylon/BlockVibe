import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react'
import { useEffect } from 'react'
import { usePaymentRelease } from '../../hooks/usePaymentRelease'
import type { EscrowRecord } from '../../types/escrow'
import { canReleaseEscrow } from '../../utils/escrowStateMachine'
import { formatTada } from '../../utils/transactionFormatters'
import { ExplorerLink } from '../transactions/ExplorerLink'
import { TransactionProgress } from '../transactions/TransactionProgress'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { FundingReview } from './FundingReview'

interface PaymentReleaseModalProps {
  escrow: EscrowRecord | null
  isOpen: boolean
  onClose: () => void
  onCompleted: () => Promise<void> | void
}

export function PaymentReleaseModal({
  escrow,
  isOpen,
  onClose,
  onCompleted,
}: PaymentReleaseModalProps) {
  const {
    prepared,
    isPreparing,
    isSubmitting,
    resultTransaction,
    error,
    reset,
    prepare,
    submit,
  } = usePaymentRelease()

  useEffect(() => {
    if (!isOpen || !escrow) return
    const eligibility = canReleaseEscrow(escrow)
    if (!eligibility.allowed) return
    void prepare(escrow.id)
  }, [isOpen, escrow, prepare])

  if (!escrow) return null

  const eligibility = canReleaseEscrow(escrow)

  const handleClose = () => {
    reset()
    onClose()
  }

  const handleConfirmRelease = async () => {
    const response = await submit(escrow.id, 'confirmed')
    if (response) {
      await onCompleted()
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={`Release Escrow Payment — ${escrow.escrowReference}`}
      description="Funds release to the awarded supplier only after verified delivery confirmation and zero active disputes."
      size="lg"
    >
      <div className="space-y-4">
        {!eligibility.allowed ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <Lock
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Payment Release Blocked</p>
              <p className="mt-0.5">{eligibility.reason}</p>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
          >
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <p>{error}</p>
          </div>
        ) : null}

        {resultTransaction ? (
          <div className="space-y-3">
            <TransactionProgress
              status={resultTransaction.status}
              isDemoTransaction={resultTransaction.isDemoTransaction}
              errorMessage={resultTransaction.errorMessage}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0F172A]">
                <CheckCircle2
                  className="h-4 w-4 text-[#059669]"
                  aria-hidden="true"
                />
                {resultTransaction.summary}
              </span>
              <ExplorerLink
                onChainTxHash={resultTransaction.onChainTxHash}
                demoReference={resultTransaction.demoReference}
                network={resultTransaction.network}
                isDemoTransaction={resultTransaction.isDemoTransaction}
              />
            </div>
            <div className="flex justify-end">
              <Button variant="navy" size="sm" onClick={handleClose}>
                Done
              </Button>
            </div>
          </div>
        ) : prepared ? (
          <div className="space-y-4">
            <FundingReview summary={prepared} mode="release" />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                isLoading={isSubmitting}
                disabled={!eligibility.allowed}
                onClick={() => void handleConfirmRelease()}
              >
                Simulate Payment Release ({formatTada(prepared.settlementAmountTada)})
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex justify-between gap-2 pt-2">
            <span className="text-xs text-[#64748B]">
              {isPreparing
                ? 'Checking release prerequisites...'
                : 'Connect Demo Wallet if needed and confirm delivery before releasing.'}
            </span>
            <Button variant="outline" size="sm" onClick={handleClose}>
              Close
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

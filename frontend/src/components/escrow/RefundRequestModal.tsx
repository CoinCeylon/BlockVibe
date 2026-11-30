import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { useWallet } from '../../hooks/useWallet'
import { escrowService } from '../../services/escrowService'
import type { EscrowRecord } from '../../types/escrow'
import { formatTada } from '../../utils/transactionFormatters'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'

interface RefundRequestModalProps {
  escrow: EscrowRecord | null
  isOpen: boolean
  onClose: () => void
  onCompleted: () => Promise<void> | void
}

export function RefundRequestModal({
  escrow,
  isOpen,
  onClose,
  onCompleted,
}: RefundRequestModalProps) {
  const { user } = useAuth()
  const { wallet, refreshBalance } = useWallet()
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!escrow) return null

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setError(null)
    try {
      await escrowService.requestRefund(
        escrow.id,
        reason,
        wallet,
        user?.fullName || 'Procurement Officer',
      )
      await refreshBalance()
      await onCompleted()
      setReason('')
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to submit refund request.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Request Escrow Refund — ${escrow.escrowReference}`}
      description="Refunds apply only to funded escrows that have not been released to the supplier."
    >
      <div className="space-y-4 text-xs">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <p className="font-semibold text-[#0F172A]">
            Refundable Amount: {formatTada(escrow.settlementAmountTada)}
          </p>
          <p className="mt-0.5 text-[#64748B]">
            {escrow.refundEligibility.reason}
          </p>
        </div>

        <Textarea
          label="Refund Justification"
          placeholder="Explain why escrow funds are being returned (e.g. non-delivery past contract deadline or mutual cancellation)..."
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            isLoading={isSubmitting}
            onClick={() => void handleSubmit()}
          >
            Confirm Demo Refund
          </Button>
        </div>
      </div>
    </Modal>
  )
}

import { ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { escrowService } from '../../services/escrowService'
import type { EscrowRecord } from '../../types/escrow'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'

interface DisputeNoticeProps {
  escrow: EscrowRecord
}

export function DisputeNotice({ escrow }: DisputeNoticeProps) {
  if (!escrow.dispute.isDisputed) return null

  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
    >
      <ShieldAlert
        className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
        aria-hidden="true"
      />
      <div>
        <p className="text-sm font-semibold">Escrow Under Active Dispute Freeze</p>
        <p className="mt-1">{escrow.dispute.reason}</p>
        <p className="mt-1 text-[11px] text-red-700">
          Opened by {escrow.dispute.openedByRole} on{' '}
          {escrow.dispute.openedAt
            ? formatDateTime(escrow.dispute.openedAt)
            : 'recently'}
          . {escrow.dispute.resolutionNote}
        </p>
      </div>
    </div>
  )
}

interface ReportDisputeModalProps {
  escrow: EscrowRecord | null
  isOpen: boolean
  openedByRole: 'buyer' | 'supplier'
  onClose: () => void
  onCompleted: () => Promise<void> | void
}

export function ReportDisputeModal({
  escrow,
  isOpen,
  openedByRole,
  onClose,
  onCompleted,
}: ReportDisputeModalProps) {
  const { user } = useAuth()
  const [reason, setReason] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!escrow) return null

  const handleSubmit = async () => {
    setIsSubmitting(true)
    setError(null)
    try {
      await escrowService.reportDispute(
        escrow.id,
        reason,
        openedByRole,
        user?.fullName || (openedByRole === 'buyer' ? 'Buyer' : 'Supplier'),
      )
      await onCompleted()
      setReason('')
      onClose()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open escrow dispute.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Open Dispute Freeze — ${escrow.escrowReference}`}
      description="Opening a dispute pauses automated payment release until reviewed."
    >
      <div className="space-y-4 text-xs">
        <Textarea
          label="Dispute Reason"
          placeholder="Describe the delivery discrepancy, specification mismatch, or settlement concern..."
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
            Confirm Dispute Freeze
          </Button>
        </div>
      </div>
    </Modal>
  )
}

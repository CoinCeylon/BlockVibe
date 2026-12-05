import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import type { DeliveryRecord } from '../../../types/delivery'
import type { DeliveryInspectionRecord } from '../../../types/inspection'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Select } from '../../ui/Select'
import { Textarea } from '../../ui/Textarea'

interface DeliveryRejectionModalProps {
  delivery: DeliveryRecord
  inspection: DeliveryInspectionRecord | null
  isOpen: boolean
  isSubmitting: boolean
  onClose: () => void
  onConfirmReject: (
    reason: string,
    correctiveActionRequest: string,
    mode: 'Rejected' | 'Correction Required',
  ) => Promise<void>
}

export function DeliveryRejectionModal({
  delivery,
  inspection,
  isOpen,
  isSubmitting,
  onClose,
  onConfirmReject,
}: DeliveryRejectionModalProps) {
  const failedChecks =
    inspection?.checks
      .filter(
        (c) => c.status === 'Failed' || c.status === 'Manual Review Required',
      )
      .map((c) => c.label) ?? []

  const [mode, setMode] = useState<'Rejected' | 'Correction Required'>(
    'Rejected',
  )
  const [reason, setReason] = useState('')
  const [correctiveAction, setCorrectiveAction] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const handleSubmit = async () => {
    if (reason.trim().length < 10) {
      setLocalError('Please provide at least 10 characters explaining the rejection reason.')
      return
    }
    setLocalError(null)
    await onConfirmReject(reason, correctiveAction, mode)
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Reject / Request Correction — ${delivery.deliveryReference}`}
      description="Payment release remains blocked until a compliant delivery is verified and accepted. Escrows are never auto-refunded upon rejection."
      size="lg"
    >
      <div className="space-y-4 text-xs">
        {failedChecks.length > 0 || (inspection?.flags.length ?? 0) > 0 ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-red-900">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Recorded Inspection Issues</p>
              <p className="mt-0.5">
                {[...failedChecks, ...(inspection?.flags ?? [])].join(', ')}
              </p>
            </div>
          </div>
        ) : null}

        <Select
          label="Decision Type"
          value={mode}
          onChange={(e) =>
            setMode(e.target.value as 'Rejected' | 'Correction Required')
          }
          options={[
            {
              label: 'Reject Delivery (Allow Resubmission)',
              value: 'Rejected',
            },
            {
              label: 'Correction Required (Supplier Remediation)',
              value: 'Correction Required',
            },
          ]}
        />

        <Textarea
          label="Rejection / Discrepancy Reason"
          rows={3}
          placeholder="Specify missing quantities, specification mismatches, or damaged units..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        <Textarea
          label="Corrective Action Request"
          rows={2}
          placeholder="Specify what the supplier must deliver or correct before resubmitting..."
          value={correctiveAction}
          onChange={(e) => setCorrectiveAction(e.target.value)}
        />

        {localError ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700">
            {localError}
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
            Confirm {mode}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

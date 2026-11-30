import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import type { DeliveryRecord } from '../../../types/delivery'
import type { DeliveryInspectionRecord } from '../../../types/inspection'
import { Button } from '../../ui/Button'
import { Modal } from '../../ui/Modal'
import { Textarea } from '../../ui/Textarea'

interface DeliveryAcceptanceModalProps {
  delivery: DeliveryRecord
  inspection: DeliveryInspectionRecord | null
  isOpen: boolean
  isSubmitting: boolean
  onClose: () => void
  onConfirmAccept: (summary: string) => Promise<void>
}

export function DeliveryAcceptanceModal({
  delivery,
  inspection,
  isOpen,
  isSubmitting,
  onClose,
  onConfirmAccept,
}: DeliveryAcceptanceModalProps) {
  const [summary, setSummary] = useState(
    inspection?.overallSummary ||
      'All contracted items inspected, counted, and accepted.',
  )
  const [confirmed, setConfirmed] = useState(false)

  const passedCount =
    inspection?.checks.filter((c) => c.status === 'Passed').length ?? 0

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Accept Delivery — ${delivery.deliveryReference}`}
      description="Confirm product acceptance based on completed buyer inspection."
      size="lg"
    >
      <div className="space-y-4 text-xs">
        <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Contract Reference</dt>
            <dd className="font-semibold text-[#0F172A]">
              {delivery.contractReference}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Awarded Supplier</dt>
            <dd className="font-semibold text-[#0F172A]">
              {delivery.supplierName}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Accepted Quantities</dt>
            <dd className="font-medium text-[#0F172A]">
              {delivery.items
                .map(
                  (i) =>
                    `${i.deliveredProductName}: ${i.deliveredQuantity} ${i.unit}`,
                )
                .join(', ')}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Inspection &amp; Outstanding Issues</dt>
            <dd className="font-medium text-[#059669]">
              {passedCount} checks passed • 0 blocking issues
            </dd>
          </div>
        </dl>

        <Textarea
          label="Acceptance Summary Note"
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />

        <label className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span className="text-[#0F172A]">
            I confirm that physical delivery verification is complete and
            authorize updating the shared escrow delivery-confirmation status.
            No automatic wallet signature will occur until reviewed in Escrow.
          </span>
        </label>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!confirmed}
            isLoading={isSubmitting}
            leftIcon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() => void onConfirmAccept(summary)}
          >
            Confirm Delivery Acceptance
          </Button>
        </div>
      </div>
    </Modal>
  )
}

import { CheckCircle2, FileText } from 'lucide-react'
import { useState } from 'react'
import type {
  DeliveredItemRecord,
  DeliveryEvidenceMetadata,
} from '../../../types/delivery'
import type { QuotationRecord } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import { formatDateShort } from '../../../utils/tenderFormatters'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Modal } from '../../ui/Modal'

interface DeliveryReviewStepProps {
  tender: Tender
  winningQuote: QuotationRecord
  items: DeliveredItemRecord[]
  actualDeliveryDate: string
  deliveryLocation: string
  deliveryMethod: string
  deliveryContactPerson: string
  deliveryReference: string
  trackingReference: string
  additionalNotes: string
  evidence: DeliveryEvidenceMetadata[]
  isSaving: boolean
  onBack: () => void
  onSaveDraft: () => Promise<void>
  onConfirmSubmit: () => Promise<void>
}

export function DeliveryReviewStep({
  tender,
  winningQuote,
  items,
  actualDeliveryDate,
  deliveryLocation,
  deliveryMethod,
  deliveryContactPerson,
  deliveryReference,
  trackingReference,
  additionalNotes,
  evidence,
  isSaving,
  onBack,
  onSaveDraft,
  onConfirmSubmit,
}: DeliveryReviewStepProps) {
  const [declared, setDeclared] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <div className="space-y-4">
      <Card padding="md" className="border-[#E2E8F0] bg-white">
        <h3 className="text-base font-semibold text-[#0F172A]">
          Review Delivery Submission
        </h3>
        <p className="mt-0.5 text-xs text-[#64748B]">
          Verify quantities, dispatch details, and handover documentation
          before submitting for buyer inspection.
        </p>

        <dl className="mt-4 grid grid-cols-1 gap-4 border-b border-[#E2E8F0] pb-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-[#64748B]">Contract &amp; Tender</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              CTR-{tender.reference} ({tender.reference})
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Delivery Reference</dt>
            <dd className="mt-0.5 font-mono font-semibold text-[#0F172A]">
              {deliveryReference}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Actual / Expected Date</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {formatDateShort(actualDeliveryDate)} (Due{' '}
              {formatDateShort(winningQuote.deliveryTerms.proposedDeliveryDate)})
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Location &amp; Method</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {deliveryLocation} • {deliveryMethod}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Contact &amp; Tracking</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {deliveryContactPerson}
              {trackingReference ? ` • ${trackingReference}` : ''}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Warranty Commitment</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {winningQuote.deliveryTerms.warrantyDetails}
            </dd>
          </div>
        </dl>

        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-[#0F172A]">
            Delivered Product Quantities
          </p>
          {items.map((item) => (
            <div
              key={item.tenderItemId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-[#0F172A]">
                  {item.deliveredProductName} ({item.deliveredBrandAndModel})
                </p>
                <p className="text-[11px] text-[#64748B]">
                  Condition: {item.itemCondition} • Warranty:{' '}
                  {item.warrantyDuration}
                </p>
              </div>
              <span
                className={`font-semibold ${
                  item.deliveredQuantity < item.requiredQuantity
                    ? 'text-amber-700'
                    : 'text-[#059669]'
                }`}
              >
                {item.deliveredQuantity} / {item.requiredQuantity} {item.unit}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4">
          <p className="text-xs font-semibold text-[#0F172A]">
            Supporting Evidence ({evidence.length} item(s))
          </p>
          {evidence.length === 0 ? (
            <p className="mt-1 text-xs text-amber-700">
              No evidence attached yet. Go back to Step 4 to attach handover
              documentation before submitting.
            </p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {evidence.map((ev) => (
                <span
                  key={ev.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] text-[#0F172A]"
                >
                  <FileText className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                  {ev.fileName} ({ev.category})
                </span>
              ))}
            </div>
          )}
        </div>

        {additionalNotes ? (
          <p className="mt-3 rounded-lg bg-[#F8FAFC] px-3 py-2 text-xs text-[#64748B]">
            Notes: {additionalNotes}
          </p>
        ) : null}

        <label className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#0F172A]">
          <input
            type="checkbox"
            checked={declared}
            onChange={(e) => setDeclared(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#10B981]"
          />
          <span>
            I confirm that the delivered product details, quantities, serial
            numbers, and handover documentation accurately reflect the physical
            delivery submitted for buyer inspection. Physical delivery acceptance
            still requires authorized buyer verification.
          </span>
        </label>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" onClick={onBack}>
            Back
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              isLoading={isSaving}
              onClick={() => void onSaveDraft()}
            >
              Save Draft
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!declared || evidence.length === 0}
              isLoading={isSaving}
              onClick={() => setConfirmOpen(true)}
            >
              Submit Delivery
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Delivery Submission"
        description="Submit this delivery record to the buyer inspection queue."
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]"
              aria-hidden="true"
            />
            <p>
              Reference <span className="font-semibold">{deliveryReference}</span>{' '}
              for contract{' '}
              <span className="font-semibold">CTR-{tender.reference}</span> will
              transition to <span className="font-semibold">Awaiting Inspection</span>.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSaving}
              onClick={() => {
                setConfirmOpen(false)
                void onConfirmSubmit()
              }}
            >
              Confirm Submission
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

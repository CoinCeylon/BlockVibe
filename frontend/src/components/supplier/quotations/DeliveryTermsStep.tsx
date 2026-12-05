import type { FieldErrors } from '../../../types/auth'
import type { QuotationDeliveryTerms } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import type { DeliveryTermsErrorField } from '../../../utils/quotationValidation'
import { formatDateShort } from '../../../utils/tenderFormatters'
import { Card, Input, Textarea } from '../../ui'

export interface DeliveryTermsStepProps {
  terms: QuotationDeliveryTerms
  tender: Tender
  errors: FieldErrors<DeliveryTermsErrorField>
  onChange: (next: QuotationDeliveryTerms) => void
}

export function DeliveryTermsStep({
  terms,
  tender,
  errors,
  onChange,
}: DeliveryTermsStepProps) {
  const update = <K extends keyof QuotationDeliveryTerms>(
    field: K,
    value: QuotationDeliveryTerms[K],
  ) => {
    onChange({ ...terms, [field]: value })
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 3: Delivery &amp; Commercial Terms
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Align your proposed delivery timeline, warranty and payment terms with
          the buyer&apos;s published tender requirements.
        </p>
      </div>

      {/* Buyer reference summary */}
      <Card variant="muted" padding="sm">
        <p className="text-xs font-semibold text-[#0F172A]">
          Buyer Requirements Reference ({tender.reference})
        </p>
        <p className="mt-1 text-xs text-[#64748B]">
          Max delivery duration:{' '}
          <strong className="text-[#0F172A]">
            {tender.eligibilityRequirements.maxDeliveryDays} days
          </strong>{' '}
          · Expected delivery:{' '}
          <strong className="text-[#0F172A]">
            {formatDateShort(tender.expectedDeliveryDate)}
          </strong>{' '}
          · Min warranty:{' '}
          <strong className="text-[#0F172A]">
            {tender.eligibilityRequirements.minimumWarrantyYears} years
          </strong>{' '}
          · Location: {tender.deliveryLocation}
        </p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          label="Delivery Duration (Days)"
          type="number"
          min={1}
          value={String(terms.deliveryDays)}
          onChange={(e) =>
            update('deliveryDays', Math.max(0, Number(e.target.value) || 0))
          }
          error={errors.deliveryDays}
          required
        />
        <Input
          label="Proposed Delivery Date"
          type="date"
          value={terms.proposedDeliveryDate}
          onChange={(e) => update('proposedDeliveryDate', e.target.value)}
          error={errors.proposedDeliveryDate}
          required
        />
        <Input
          label="Quotation Validity (Days)"
          type="number"
          min={7}
          value={String(terms.validityDays)}
          onChange={(e) =>
            update('validityDays', Math.max(0, Number(e.target.value) || 0))
          }
          error={errors.validityDays}
          required
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Delivery Method"
          placeholder="e.g. Direct Campus Delivery & Handover"
          value={terms.deliveryMethod}
          onChange={(e) => update('deliveryMethod', e.target.value)}
          error={errors.deliveryMethod}
          required
        />
        <Input
          label="Warranty Details"
          placeholder="e.g. 3 years on-site hardware warranty"
          value={terms.warrantyDetails}
          onChange={(e) => update('warrantyDetails', e.target.value)}
          error={errors.warrantyDetails}
          required
        />
      </div>

      <Input
        label="Payment Terms"
        value={terms.paymentTerms}
        onChange={(e) => update('paymentTerms', e.target.value)}
        error={errors.paymentTerms}
        required
      />

      <Textarea
        label="Additional Commercial Conditions"
        rows={3}
        placeholder="After-sales service, replacement units or shipping insurance notes..."
        value={terms.additionalConditions}
        onChange={(e) => update('additionalConditions', e.target.value)}
      />
    </div>
  )
}

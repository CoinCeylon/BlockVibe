import { Card } from '../../ui/Card'
import { Input } from '../../ui/Input'
import { Textarea } from '../../ui/Textarea'

interface DeliveryInformationStepProps {
  actualDeliveryDate: string
  deliveryLocation: string
  deliveryMethod: string
  deliveryContactPerson: string
  deliveryReference: string
  trackingReference: string
  additionalNotes: string
  errors: Record<string, string>
  onFieldChange: (
    field:
      | 'actualDeliveryDate'
      | 'deliveryLocation'
      | 'deliveryMethod'
      | 'deliveryContactPerson'
      | 'deliveryReference'
      | 'trackingReference'
      | 'additionalNotes',
    value: string,
  ) => void
}

export function DeliveryInformationStep({
  actualDeliveryDate,
  deliveryLocation,
  deliveryMethod,
  deliveryContactPerson,
  deliveryReference,
  trackingReference,
  additionalNotes,
  errors,
  onFieldChange,
}: DeliveryInformationStepProps) {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Handover &amp; Dispatch Details
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Provide dispatch reference, destination handover contact, and delivery
        date.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Delivery Reference"
          value={deliveryReference}
          error={errors.deliveryReference}
          onChange={(e) => onFieldChange('deliveryReference', e.target.value)}
        />
        <Input
          label="Delivery Date"
          type="date"
          value={actualDeliveryDate}
          error={errors.actualDeliveryDate}
          onChange={(e) => onFieldChange('actualDeliveryDate', e.target.value)}
        />
        <Input
          label="Delivery Location"
          value={deliveryLocation}
          error={errors.deliveryLocation}
          onChange={(e) => onFieldChange('deliveryLocation', e.target.value)}
        />
        <Input
          label="Delivery Method"
          value={deliveryMethod}
          error={errors.deliveryMethod}
          onChange={(e) => onFieldChange('deliveryMethod', e.target.value)}
        />
        <Input
          label="Delivery Contact Person"
          value={deliveryContactPerson}
          error={errors.deliveryContactPerson}
          onChange={(e) =>
            onFieldChange('deliveryContactPerson', e.target.value)
          }
        />
        <Input
          label="Courier / Dispatch Tracking Reference (Optional)"
          placeholder="e.g. TRK-LT-2026-001"
          value={trackingReference}
          onChange={(e) => onFieldChange('trackingReference', e.target.value)}
        />
        <div className="sm:col-span-2">
          <Textarea
            label="Additional Handover Notes (Optional)"
            rows={3}
            placeholder="Gate pass reference, unloading notes, or installation scheduling..."
            value={additionalNotes}
            onChange={(e) => onFieldChange('additionalNotes', e.target.value)}
          />
        </div>
      </div>
    </Card>
  )
}

import { AlertTriangle } from 'lucide-react'
import type { DeliveredItemRecord } from '../../../types/delivery'
import { hasPartialDeliveryQuantity } from '../../../utils/deliveryValidation'
import { Card } from '../../ui/Card'
import { Input } from '../../ui/Input'
import { Select } from '../../ui/Select'
import { Textarea } from '../../ui/Textarea'

interface DeliveredItemsStepProps {
  items: DeliveredItemRecord[]
  errors: Record<string, string>
  onChange: (nextItems: DeliveredItemRecord[]) => void
}

export function DeliveredItemsStep({
  items,
  errors,
  onChange,
}: DeliveredItemsStepProps) {
  const isPartial = hasPartialDeliveryQuantity(items)

  const updateItem = <K extends keyof DeliveredItemRecord>(
    index: number,
    key: K,
    value: DeliveredItemRecord[K],
  ) => {
    onChange(
      items.map((item, idx) =>
        idx === index ? { ...item, [key]: value } : item,
      ),
    )
  }

  return (
    <div className="space-y-4">
      {isPartial ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Partial Delivery Quantity Entered</p>
            <p className="mt-0.5">
              One or more items show a delivered quantity lower than the
              contracted quantity. Partial deliveries require manual buyer review
              and cannot automatically authorize full payment settlement.
            </p>
          </div>
        </div>
      ) : null}

      {items.map((item, index) => (
        <Card key={item.tenderItemId} padding="md" className="border-[#E2E8F0] bg-white">
          <div className="mb-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
            <p className="font-semibold text-[#0F172A]">
              Contract Baseline — {item.requiredProductName} ({item.requiredQuantity}{' '}
              {item.unit})
            </p>
            <p className="mt-0.5 text-[#64748B]">
              Awarded Offer: {item.offeredProductName} ({item.offeredBrand}{' '}
              {item.offeredModel}) • Required Specs: {item.requiredSpecs} • Min
              Warranty: {item.requiredMinimumWarranty}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Delivered Product Name"
              value={item.deliveredProductName}
              error={errors[`item_${index}_name`]}
              onChange={(e) =>
                updateItem(index, 'deliveredProductName', e.target.value)
              }
            />
            <Input
              label="Brand & Model"
              value={item.deliveredBrandAndModel}
              error={errors[`item_${index}_brand`]}
              onChange={(e) =>
                updateItem(index, 'deliveredBrandAndModel', e.target.value)
              }
            />
            <Input
              label={`Delivered Quantity (${item.unit})`}
              type="number"
              min={1}
              value={String(item.deliveredQuantity)}
              error={errors[`item_${index}_qty`]}
              onChange={(e) =>
                updateItem(
                  index,
                  'deliveredQuantity',
                  Math.max(0, Number(e.target.value) || 0),
                )
              }
            />
            <Input
              label="Warranty Duration"
              value={item.warrantyDuration}
              error={errors[`item_${index}_warranty`]}
              onChange={(e) =>
                updateItem(index, 'warrantyDuration', e.target.value)
              }
            />
            <Select
              label="Item Condition"
              value={item.itemCondition}
              onChange={(e) =>
                updateItem(
                  index,
                  'itemCondition',
                  e.target.value as DeliveredItemRecord['itemCondition'],
                )
              }
              options={[
                { label: 'New / Mint', value: 'New / Mint' },
                {
                  label: 'Minor Packaging Wear',
                  value: 'Minor Packaging Wear',
                },
                {
                  label: 'Damaged / Defective',
                  value: 'Damaged / Defective',
                },
              ]}
            />
            <Input
              label="Serial Numbers / Batch Range"
              placeholder="e.g. SN-2026-001 to SN-2026-020"
              value={item.serialNumbers}
              onChange={(e) => updateItem(index, 'serialNumbers', e.target.value)}
            />
            <div className="sm:col-span-2">
              <Textarea
                label="Delivered Technical Specifications"
                rows={2}
                value={item.deliveredSpecs}
                error={errors[`item_${index}_specs`]}
                onChange={(e) =>
                  updateItem(index, 'deliveredSpecs', e.target.value)
                }
              />
            </div>
            <div className="sm:col-span-2">
              <Textarea
                label="Item Delivery Notes (Optional)"
                rows={2}
                placeholder="Packaging condition, calibration certificates, or handover observations..."
                value={item.deliveryNotes}
                onChange={(e) =>
                  updateItem(index, 'deliveryNotes', e.target.value)
                }
              />
            </div>
          </div>
        </Card>
      ))}
    </div>
  )
}

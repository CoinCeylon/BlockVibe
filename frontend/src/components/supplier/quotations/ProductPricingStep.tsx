import type { QuotationLineItem } from '../../../types/quotation'
import {
  calculateItemSubtotal,
  calculateQuotationPricing,
} from '../../../utils/quotationCalculations'
import type { QuotationItemRowErrors } from '../../../utils/quotationValidation'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Card, Input, Textarea } from '../../ui'
import { QuotationPriceSummary } from './QuotationPriceSummary'

export interface ProductPricingStepProps {
  items: QuotationLineItem[]
  taxRatePercent: string
  discountAmount: string
  buyerMaxBudget: number
  errors: Record<string, QuotationItemRowErrors>
  onItemsChange: (items: QuotationLineItem[]) => void
  onTaxChange: (val: string) => void
  onDiscountChange: (val: string) => void
}

export function ProductPricingStep({
  items,
  taxRatePercent,
  discountAmount,
  buyerMaxBudget,
  errors,
  onItemsChange,
  onTaxChange,
  onDiscountChange,
}: ProductPricingStepProps) {
  const pricing = calculateQuotationPricing(
    items,
    Number(taxRatePercent) || 0,
    Number(discountAmount) || 0,
  )

  const updateItem = <K extends keyof QuotationLineItem>(
    tenderItemId: string,
    field: K,
    value: QuotationLineItem[K],
  ) => {
    onItemsChange(
      items.map((item) =>
        item.tenderItemId === tenderItemId ? { ...item, [field]: value } : item,
      ),
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 2: Product &amp; Pricing Details
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Specify your offered products, unit pricing in LKR, warranty coverage
          and applicable taxes or discounts.
        </p>
      </div>

      <div className="space-y-4">
        {items.map((item, idx) => {
          const rowError = errors[item.tenderItemId] ?? {}
          const lineSubtotal = calculateItemSubtotal(item)

          return (
            <Card key={item.tenderItemId} variant="muted" padding="md">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
                <div>
                  <span className="text-xs font-semibold text-[#059669]">
                    Requested Item #{idx + 1}
                  </span>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    {item.requestedItemName}
                  </h3>
                </div>
                <Badge variant="neutral" size="sm">
                  Line Subtotal: {formatLkr(lineSubtotal)}
                </Badge>
              </div>

              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <Input
                    label="Offered Product"
                    placeholder="e.g. ThinkPad L15 Gen 4"
                    value={item.offeredProduct}
                    onChange={(e) =>
                      updateItem(
                        item.tenderItemId,
                        'offeredProduct',
                        e.target.value,
                      )
                    }
                    error={rowError.offeredProduct}
                    required
                  />
                  <Input
                    label="Brand"
                    placeholder="e.g. Lenovo"
                    value={item.brand}
                    onChange={(e) =>
                      updateItem(item.tenderItemId, 'brand', e.target.value)
                    }
                    error={rowError.brand}
                    required
                  />
                  <Input
                    label="Model"
                    placeholder="e.g. TP-L15G4-32G"
                    value={item.model}
                    onChange={(e) =>
                      updateItem(item.tenderItemId, 'model', e.target.value)
                    }
                    error={rowError.model}
                    required
                  />
                </div>

                <Input
                  label="Product Description"
                  value={item.description}
                  onChange={(e) =>
                    updateItem(item.tenderItemId, 'description', e.target.value)
                  }
                />

                <div className="grid gap-4 sm:grid-cols-4">
                  <Input
                    label="Quantity"
                    type="number"
                    min={1}
                    value={String(item.quantity)}
                    onChange={(e) =>
                      updateItem(
                        item.tenderItemId,
                        'quantity',
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    error={rowError.quantity}
                    required
                  />
                  <Input label="Unit" value={item.unit} disabled />
                  <Input
                    label="Unit Price (LKR)"
                    type="number"
                    min={1}
                    placeholder="e.g. 105000"
                    value={item.unitPrice > 0 ? String(item.unitPrice) : ''}
                    onChange={(e) =>
                      updateItem(
                        item.tenderItemId,
                        'unitPrice',
                        Math.max(0, Number(e.target.value) || 0),
                      )
                    }
                    error={rowError.unitPrice}
                    required
                  />
                  <Input
                    label="Warranty Period"
                    placeholder="e.g. 3 years"
                    value={item.warrantyPeriod}
                    onChange={(e) =>
                      updateItem(
                        item.tenderItemId,
                        'warrantyPeriod',
                        e.target.value,
                      )
                    }
                    error={rowError.warrantyPeriod}
                    required
                  />
                </div>

                <Textarea
                  label="Technical Specifications"
                  rows={2}
                  value={item.technicalSpecifications}
                  onChange={(e) =>
                    updateItem(
                      item.tenderItemId,
                      'technicalSpecifications',
                      e.target.value,
                    )
                  }
                  error={rowError.technicalSpecifications}
                  required
                />

                <Input
                  label="Additional Notes"
                  placeholder="Optional batch, calibration or packaging notes"
                  value={item.additionalNotes}
                  onChange={(e) =>
                    updateItem(
                      item.tenderItemId,
                      'additionalNotes',
                      e.target.value,
                    )
                  }
                />
              </div>
            </Card>
          )
        })}
      </div>

      {/* Taxes & Discounts */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Taxes (%)"
          type="number"
          min={0}
          step="0.5"
          helperText="Leave 0 if unit prices are tax-inclusive"
          value={taxRatePercent}
          onChange={(e) => onTaxChange(e.target.value)}
        />
        <Input
          label="Discount Amount (LKR)"
          type="number"
          min={0}
          value={discountAmount}
          onChange={(e) => onDiscountChange(e.target.value)}
        />
      </div>

      <QuotationPriceSummary
        pricing={pricing}
        buyerMaxBudget={buyerMaxBudget}
      />
    </div>
  )
}

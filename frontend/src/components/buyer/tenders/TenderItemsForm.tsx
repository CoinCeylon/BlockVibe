import { Plus, Trash2 } from 'lucide-react'
import { createEmptyTenderItem } from '../../../hooks/useTenderForm'
import type { TenderItem } from '../../../types/tender'
import type { ItemsValidationResult } from '../../../utils/tenderValidation'
import { Button, Card, Input, Textarea } from '../../ui'

export interface TenderItemsFormProps {
  items: TenderItem[]
  validation: ItemsValidationResult
  onChangeItems: (items: TenderItem[]) => void
}

export function TenderItemsForm({
  items,
  validation,
  onChangeItems,
}: TenderItemsFormProps) {
  const handleItemFieldChange = <K extends keyof TenderItem>(
    itemId: string,
    field: K,
    value: TenderItem[K],
  ) => {
    onChangeItems(
      items.map((item) =>
        item.id === itemId ? { ...item, [field]: value } : item,
      ),
    )
  }

  const handleAddItem = () => {
    onChangeItems([...items, createEmptyTenderItem()])
  }

  const handleRemoveItem = (itemId: string) => {
    if (items.length <= 1) {
      return
    }
    onChangeItems(items.filter((item) => item.id !== itemId))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Step 2: Product &amp; Service Requirements
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Add each requested line item with quantities, technical
            specifications and warranty expectations.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddItem}
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
        >
          Add Item Row
        </Button>
      </div>

      {validation.listError && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {validation.listError}
        </p>
      )}

      <div className="space-y-4">
        {items.map((item, index) => {
          const rowError = validation.rowErrors[item.id] ?? {}

          return (
            <Card key={item.id} variant="muted" padding="md">
              <div className="mb-4 flex items-center justify-between border-b border-[#E2E8F0] pb-2.5">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Line Item #{index + 1}
                </h3>
                {items.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveItem(item.id)}
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Remove
                  </Button>
                )}
              </div>

              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Input
                      label="Product or Service Name"
                      placeholder="e.g. Developer Laptop Workstation"
                      value={item.name}
                      onChange={(e) =>
                        handleItemFieldChange(item.id, 'name', e.target.value)
                      }
                      error={rowError.name}
                      required
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      label="Quantity"
                      type="number"
                      min={1}
                      value={String(item.quantity)}
                      onChange={(e) =>
                        handleItemFieldChange(
                          item.id,
                          'quantity',
                          Math.max(0, Number(e.target.value) || 0),
                        )
                      }
                      error={rowError.quantity}
                      required
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      label="Unit"
                      placeholder="Units / Licenses"
                      value={item.unit}
                      onChange={(e) =>
                        handleItemFieldChange(item.id, 'unit', e.target.value)
                      }
                      error={rowError.unit}
                      required
                    />
                  </div>
                </div>

                <Input
                  label="Item Description"
                  placeholder="Concise summary of the item or service"
                  value={item.description}
                  onChange={(e) =>
                    handleItemFieldChange(
                      item.id,
                      'description',
                      e.target.value,
                    )
                  }
                  error={rowError.description}
                  required
                />

                <Textarea
                  label="Technical Specifications"
                  rows={3}
                  placeholder="Processor, memory, storage, standards, tolerances..."
                  value={item.technicalSpecifications}
                  onChange={(e) =>
                    handleItemFieldChange(
                      item.id,
                      'technicalSpecifications',
                      e.target.value,
                    )
                  }
                  error={rowError.technicalSpecifications}
                  required
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Minimum Warranty (Where Applicable)"
                    placeholder="e.g. 2 years on-site hardware warranty"
                    value={item.minimumWarranty}
                    onChange={(e) =>
                      handleItemFieldChange(
                        item.id,
                        'minimumWarranty',
                        e.target.value,
                      )
                    }
                  />
                  <Input
                    label="Additional Requirements"
                    placeholder="e.g. Factory-sealed packaging"
                    value={item.additionalRequirements}
                    onChange={(e) =>
                      handleItemFieldChange(
                        item.id,
                        'additionalRequirements',
                        e.target.value,
                      )
                    }
                  />
                </div>
              </div>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

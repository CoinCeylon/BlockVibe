import { AlertTriangle, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
} from '../../types/verification'
import { formatLkr } from '../../utils/tenderFormatters'
import { Button, Input } from '../ui'

export interface TamperingDemoProps {
  integrity: QuotationIntegrityRecord
  isBusy: boolean
  onSimulateTamper: (modified: QuotationSnapshotValues) => Promise<void>
  onReset: () => Promise<void>
}

export function TamperingDemo({
  integrity,
  isBusy,
  onSimulateTamper,
  onReset,
}: TamperingDemoProps) {
  const activeCopy =
    integrity.demoModifiedSnapshot ?? integrity.originalSnapshot

  const [priceInput, setPriceInput] = useState(String(activeCopy.totalAmountLkr))
  const [warrantyInput, setWarrantyInput] = useState(
    String(activeCopy.warrantyYears),
  )
  const [deliveryInput, setDeliveryInput] = useState(
    String(activeCopy.deliveryDays),
  )

  const handleApplyModifiedCopy = () => {
    void onSimulateTamper({
      totalAmountLkr: Number(priceInput) || integrity.originalSnapshot.totalAmountLkr,
      warrantyYears: Number(warrantyInput) || integrity.originalSnapshot.warrantyYears,
      deliveryDays: Number(deliveryInput) || integrity.originalSnapshot.deliveryDays,
      quantity: integrity.originalSnapshot.quantity,
    })
  }

  const handleReset = () => {
    setPriceInput(String(integrity.originalSnapshot.totalAmountLkr))
    setWarrantyInput(String(integrity.originalSnapshot.warrantyYears))
    setDeliveryInput(String(integrity.originalSnapshot.deliveryDays))
    void onReset()
  }

  return (
    <div className="mt-5 space-y-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-[#0F172A]">
            Synthetic Modification Comparison Demo
          </h4>
          <p className="text-[11px] text-[#64748B]">
            Modify a temporary copy below without changing the original
            submitted quotation record.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={isBusy}
          onClick={handleReset}
          leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Reset Demo
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Original Submitted Snapshot */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
          <p className="font-semibold text-[#059669]">
            Original Submitted Quotation (Preserved)
          </p>
          <dl className="mt-2.5 grid grid-cols-2 gap-2">
            <div>
              <dt className="text-[#64748B]">Total Price</dt>
              <dd className="font-bold text-[#0F172A]">
                {formatLkr(integrity.originalSnapshot.totalAmountLkr)}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Warranty</dt>
              <dd className="font-semibold text-[#0F172A]">
                {integrity.originalSnapshot.warrantyYears} years
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Delivery</dt>
              <dd className="font-semibold text-[#0F172A]">
                {integrity.originalSnapshot.deliveryDays} days
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Quantity</dt>
              <dd className="font-semibold text-[#0F172A]">
                {integrity.originalSnapshot.quantity} units
              </dd>
            </div>
          </dl>
        </div>

        {/* Modified Copy Simulator */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs">
          <p className="mb-2.5 font-semibold text-[#0F172A]">
            Modified Copy (Local Comparison Test)
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            <Input
              label="Total (LKR)"
              type="number"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value)}
            />
            <Input
              label="Warranty (Yrs)"
              type="number"
              value={warrantyInput}
              onChange={(e) => setWarrantyInput(e.target.value)}
            />
            <Input
              label="Delivery (Days)"
              type="number"
              value={deliveryInput}
              onChange={(e) => setDeliveryInput(e.target.value)}
            />
          </div>
          <div className="mt-3 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isBusy}
              onClick={handleApplyModifiedCopy}
              leftIcon={
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              }
            >
              Compare Modified Copy
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

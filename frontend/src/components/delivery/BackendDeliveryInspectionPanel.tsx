import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react'
import { useState } from 'react'
import type {
  BackendDeliveryStatus,
  BackendDeliverySummary,
  BackendInspectionDecision,
  BackendInspectionSummary,
} from '../../types/delivery'
import type {
  CreateDeliveryRequestInput,
  InspectDeliveryRequestInput,
} from '../../utils/deliveryIntegration'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Badge, Button, Card, CardHeader, CardTitle, Input, Spinner } from '../ui'

export interface BackendDeliveryInspectionPanelProps {
  mode: 'buyer' | 'supplier'
  contractId: string | null
  deliveries: BackendDeliverySummary[]
  inspection: BackendInspectionSummary | null
  selectedDeliveryId: string | null
  isEndpointEnabled: boolean
  hasActiveOrAcceptedDelivery: boolean
  isLoadingStatus: boolean
  isMutating: boolean
  statusError: string | null
  actionError: string | null
  notice: { type: 'success' | 'warning'; message: string } | null
  onRefresh: () => void
  onSelectDelivery: (deliveryId: string) => void
  onSubmitDelivery?: (input: CreateDeliveryRequestInput) => Promise<boolean>
  onSubmitInspection?: (
    deliveryId: string,
    input: InspectDeliveryRequestInput,
  ) => Promise<boolean>
}

const DELIVERY_STATUS_META: Record<
  BackendDeliveryStatus,
  { label: string; variant: 'blue' | 'emerald' | 'red' }
> = {
  submitted: { label: 'Submitted (submitted)', variant: 'blue' },
  accepted: { label: 'Accepted (accepted)', variant: 'emerald' },
  rejected: { label: 'Rejected (rejected)', variant: 'red' },
}

export function BackendDeliveryInspectionPanel({
  mode,
  contractId,
  deliveries,
  inspection,
  selectedDeliveryId,
  isEndpointEnabled,
  hasActiveOrAcceptedDelivery,
  isLoadingStatus,
  isMutating,
  statusError,
  actionError,
  notice,
  onRefresh,
  onSelectDelivery,
  onSubmitDelivery,
  onSubmitInspection,
}: BackendDeliveryInspectionPanelProps) {
  // Supplier complete-delivery form state
  const [deliveryReference, setDeliveryReference] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [deliveryNotes, setDeliveryNotes] = useState('')
  const [itemRows, setItemRows] = useState<
    Array<{ tenderItemId: string; quantity: string }>
  >([{ tenderItemId: '', quantity: '1' }])
  const [formValidationError, setFormValidationError] = useState<string | null>(
    null,
  )

  // Buyer inspection form state
  const [decision, setDecision] = useState<BackendInspectionDecision>('accepted')
  const [inspectionNotes, setInspectionNotes] = useState('')
  const [inspectItems, setInspectItems] = useState<
    Array<{ tenderItemId: string; quantityAccepted: string; passed: boolean }>
  >([])

  const activeDelivery =
    deliveries.find((d) => d.deliveryId === selectedDeliveryId) ??
    deliveries[0] ??
    null

  const syncInspectItemsFromDelivery = (delivery: BackendDeliverySummary) => {
    setInspectItems(
      delivery.deliveredItems.map((item) => ({
        tenderItemId: item.tenderItemId,
        quantityAccepted: String(item.quantity),
        passed: true,
      })),
    )
  }

  const effectiveInspectItems =
    inspectItems.length > 0
      ? inspectItems
      : (activeDelivery?.deliveredItems.map((item) => ({
          tenderItemId: item.tenderItemId,
          quantityAccepted: String(item.quantity),
          passed: decision === 'accepted',
        })) ?? [])

  const handleSupplierSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!onSubmitDelivery || !isEndpointEnabled || hasActiveOrAcceptedDelivery) {
      return
    }
    setFormValidationError(null)
    if (!deliveryReference.trim() || !deliveryDate.trim()) {
      setFormValidationError(
        'Delivery reference and delivery date are required.',
      )
      return
    }

    const parsedItems = itemRows.map((row) => ({
      tenderItemId: row.tenderItemId.trim(),
      quantity: Number.parseInt(row.quantity, 10),
    }))
    if (
      parsedItems.length === 0 ||
      parsedItems.some((i) => !i.tenderItemId || !Number.isInteger(i.quantity) || i.quantity < 1)
    ) {
      setFormValidationError(
        'Every delivered item requires a valid tender_item_id and positive integer quantity.',
      )
      return
    }

    const ok = await onSubmitDelivery({
      deliveryReference: deliveryReference.trim(),
      deliveryDate: deliveryDate.trim(),
      deliveredItems: parsedItems,
      notes: deliveryNotes.trim() || null,
    })
    if (ok) {
      setDeliveryReference('')
      setDeliveryNotes('')
    }
  }

  const handleBuyerInspect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!onSubmitInspection || !activeDelivery || !isEndpointEnabled) return
    setFormValidationError(null)

    if (decision === 'rejected' && !inspectionNotes.trim()) {
      setFormValidationError(
        'Explanatory notes are required when rejecting a delivery.',
      )
      return
    }

    const parsedResults = effectiveInspectItems.map((row) => ({
      tenderItemId: row.tenderItemId.trim(),
      quantityAccepted: Number.parseInt(row.quantityAccepted, 10),
      passed: row.passed,
    }))
    if (
      parsedResults.length === 0 ||
      parsedResults.some(
        (r) =>
          !r.tenderItemId ||
          !Number.isInteger(r.quantityAccepted) ||
          r.quantityAccepted < 0,
      )
    ) {
      setFormValidationError(
        'Each inspected item requires a valid tender_item_id and nonnegative quantity_accepted.',
      )
      return
    }

    await onSubmitInspection(activeDelivery.deliveryId, {
      decision,
      inspectionResults: parsedResults,
      expectedDeliveredItems: activeDelivery.deliveredItems.map((item) => ({
        tenderItemId: item.tenderItemId,
        quantity: item.quantity,
      })),
      notes: inspectionNotes.trim() || null,
    })
  }

  const effectiveContractStatus =
    inspection?.contractStatus ?? activeDelivery?.contractStatus ?? null
  const effectiveEscrowEligible =
    inspection?.escrowReleaseEligible ??
    activeDelivery?.escrowReleaseEligible ??
    false

  return (
    <Card variant="default" padding="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-4.5 w-4.5 text-[#059669]" aria-hidden="true" />
            <CardHeader className="mb-0">
              <CardTitle>
                Contract Delivery &amp; Inspection Integration (Proposed API)
              </CardTitle>
            </CardHeader>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isEndpointEnabled ? 'blue' : 'neutral'} size="sm">
              {isEndpointEnabled
                ? 'Flag Enabled'
                : 'Flag Disabled (VITE_ENABLE_DELIVERY_INTEGRATION=false)'}
            </Badge>
            {effectiveContractStatus && (
              <Badge variant="navy" size="sm">
                Contract: {effectiveContractStatus}
              </Badge>
            )}
            <Badge
              variant={effectiveEscrowEligible ? 'emerald' : 'neutral'}
              size="sm"
            >
              escrow_release_eligible: {String(effectiveEscrowEligible)}
            </Badge>
            {isEndpointEnabled && contractId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isLoadingStatus || isMutating}
                onClick={onRefresh}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Refresh Deliveries
              </Button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#64748B]">
          Supports one complete contract delivery submitted strictly by the
          winning supplier (<span className="font-mono">submitted</span>,{' '}
          <span className="font-mono">accepted</span>,{' '}
          <span className="font-mono">rejected</span>). Inspection acceptance
          sets <span className="font-mono">escrow_release_eligible</span> only
          and <strong>never automatically releases Cardano escrow funds</strong>.
        </p>

        {isLoadingStatus && isEndpointEnabled && (
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs text-[#64748B]">
            <Spinner size="sm" label="Loading contract deliveries" />
            <span>Loading backend delivery &amp; inspection state...</span>
          </div>
        )}

        {(statusError || actionError || formValidationError) && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{formValidationError ?? actionError ?? statusError}</span>
          </div>
        )}

        {notice && (
          <div
            role={notice.type === 'success' ? 'status' : 'alert'}
            className={
              notice.type === 'success'
                ? 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900'
                : 'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900'
            }
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            )}
            <span>{notice.message}</span>
          </div>
        )}

        {/* Deliveries list */}
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#0F172A]">
            Contract Deliveries ({deliveries.length})
          </p>
          {deliveries.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
              {isEndpointEnabled
                ? 'No delivery submissions recorded for this contract yet.'
                : 'Proposed delivery endpoints remain disabled (VITE_ENABLE_DELIVERY_INTEGRATION=false). Use Demo Mode for synthetic delivery & inspection workflows.'}
            </div>
          ) : (
            <div className="space-y-2">
              {deliveries.map((del) => {
                const meta = DELIVERY_STATUS_META[del.status]
                const isSelected = activeDelivery?.deliveryId === del.deliveryId
                return (
                  <div
                    key={del.deliveryId}
                    className={`rounded-xl border p-3.5 text-xs ${
                      isSelected
                        ? 'border-[#0F172A] bg-[#F8FAFC]'
                        : 'border-[#E2E8F0] bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[#0F172A]">
                          {del.deliveryReference}
                        </span>
                        <Badge variant={meta.variant} size="sm">
                          {meta.label}
                        </Badge>
                        {del.submittedAt && (
                          <span className="text-[#64748B]">
                            Submitted {formatDateTime(del.submittedAt)}
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          onSelectDelivery(del.deliveryId)
                          syncInspectItemsFromDelivery(del)
                        }}
                      >
                        {isSelected ? 'Selected' : 'Inspect / View'}
                      </Button>
                    </div>
                    <p className="mt-1.5 text-[#64748B]">
                      Delivery Date: <strong>{del.deliveryDate}</strong> · Items:{' '}
                      {del.deliveredItems
                        .map((i) => `${i.tenderItemId} × ${i.quantity}`)
                        .join(', ')}
                    </p>
                    {del.notes && (
                      <p className="mt-1 text-[#0F172A]">Notes: {del.notes}</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Inspection Outcome Summary */}
        {inspection && (
          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                <span>Inspection Record ({inspection.status})</span>
              </div>
              <Badge
                variant={inspection.escrowReleaseEligible ? 'emerald' : 'neutral'}
                size="sm"
              >
                escrow_release_eligible: {String(inspection.escrowReleaseEligible)}
              </Badge>
            </div>
            <p className="text-[#64748B]">
              Decision: <strong>{inspection.decision ?? 'Pending'}</strong> ·
              Contract Status: <strong>{inspection.contractStatus ?? '—'}</strong> ·
              Inspected At:{' '}
              <strong>
                {inspection.inspectedAt
                  ? formatDateTime(inspection.inspectedAt)
                  : 'Pending'}
              </strong>
            </p>
            {inspection.notes && (
              <p className="text-[#0F172A]">Inspector Notes: {inspection.notes}</p>
            )}
            {inspection.inspectionResults.length > 0 && (
              <ul className="space-y-1 pt-1">
                {inspection.inspectionResults.map((res) => (
                  <li key={res.tenderItemId} className="font-mono text-[11px]">
                    • {res.tenderItemId}: accepted {res.quantityAccepted} —{' '}
                    {res.passed ? 'PASSED' : 'FAILED'}
                  </li>
                ))}
              </ul>
            )}
            <p className="pt-1 text-[11px] font-medium text-[#2563EB]">
              Escrow release remains a separate explicit buyer action on the
              Cardano Escrow panel even when escrow_release_eligible is true.
            </p>
          </div>
        )}

        {/* Winning Supplier: Complete Delivery Submission */}
        {mode === 'supplier' && (
          <form
            onSubmit={(e) => void handleSupplierSubmit(e)}
            className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#0F172A]">
                Submit Complete Contract Delivery (Winning Supplier Only)
              </p>
              {hasActiveOrAcceptedDelivery && (
                <Badge variant="amber" size="sm">
                  Active/Accepted Delivery Exists — Duplicate Disabled
                </Badge>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Delivery Reference"
                value={deliveryReference}
                onChange={(e) => setDeliveryReference(e.target.value)}
                placeholder="DEL-2026-001"
                disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
              />
              <Input
                label="Delivery Date"
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Delivered Items (Complete Contract Quantities Required)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
                  onClick={() =>
                    setItemRows((prev) => [
                      ...prev,
                      { tenderItemId: '', quantity: '1' },
                    ])
                  }
                  leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Add Item
                </Button>
              </div>
              {itemRows.map((row, idx) => (
                <div key={idx} className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[200px] flex-1">
                    <Input
                      label={`Tender Item UUID #${idx + 1}`}
                      value={row.tenderItemId}
                      onChange={(e) =>
                        setItemRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, tenderItemId: e.target.value } : r,
                          ),
                        )
                      }
                      disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
                    />
                  </div>
                  <div className="w-32">
                    <Input
                      label="Quantity"
                      type="number"
                      min={1}
                      value={row.quantity}
                      onChange={(e) =>
                        setItemRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, quantity: e.target.value } : r,
                          ),
                        )
                      }
                      disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
                    />
                  </div>
                  {itemRows.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
                      onClick={() =>
                        setItemRows((prev) => prev.filter((_, i) => i !== idx))
                      }
                      leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>

            <Input
              label="Delivery Notes (Optional)"
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              disabled={!isEndpointEnabled || hasActiveOrAcceptedDelivery}
            />

            <Button
              type="submit"
              variant={
                isEndpointEnabled && !hasActiveOrAcceptedDelivery
                  ? 'primary'
                  : 'outline'
              }
              size="sm"
              disabled={
                !isEndpointEnabled ||
                !contractId ||
                hasActiveOrAcceptedDelivery ||
                isMutating
              }
              isLoading={isMutating}
              leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isEndpointEnabled
                ? 'Submit Complete Delivery'
                : 'Submit Delivery (Disabled: VITE_ENABLE_DELIVERY_INTEGRATION=false)'}
            </Button>
          </form>
        )}

        {/* Authorized Buyer: Inspect Submitted Delivery */}
        {mode === 'buyer' && activeDelivery && (
          <form
            onSubmit={(e) => void handleBuyerInspect(e)}
            className="space-y-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
                <ClipboardCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
                <span>
                  Inspect Delivery {activeDelivery.deliveryReference} (Authorized
                  Buyer Only)
                </span>
              </div>
              {activeDelivery.status !== 'submitted' && (
                <Badge variant="neutral" size="sm">
                  Already {activeDelivery.status} — Locked
                </Badge>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {(['accepted', 'rejected'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  disabled={!isEndpointEnabled || activeDelivery.status !== 'submitted'}
                  onClick={() => setDecision(opt)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    decision === opt
                      ? opt === 'accepted'
                        ? 'border-[#059669] bg-emerald-50 text-[#059669]'
                        : 'border-red-600 bg-red-50 text-red-700'
                      : 'border-[#E2E8F0] bg-white text-[#64748B]'
                  }`}
                >
                  Decision: {opt}
                </button>
              ))}
            </div>

            {effectiveInspectItems.length === 0 ? (
              <p className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs text-[#64748B]">
                No delivered items were returned on this delivery record.
              </p>
            ) : (
              effectiveInspectItems.map((item, idx) => (
              <div
                key={item.tenderItemId || idx}
                className="flex flex-wrap items-end gap-3 rounded-lg border border-[#E2E8F0] bg-white p-2.5 text-xs"
              >
                <span className="font-mono font-semibold text-[#0F172A]">
                  {item.tenderItemId}
                </span>
                <div className="w-36">
                  <Input
                    label="Quantity Accepted"
                    type="number"
                    min={0}
                    value={item.quantityAccepted}
                    disabled={
                      !isEndpointEnabled || activeDelivery.status !== 'submitted'
                    }
                    onChange={(e) => {
                      const val = e.target.value
                      setInspectItems(() =>
                        effectiveInspectItems.map((r, i) =>
                          i === idx ? { ...r, quantityAccepted: val } : r,
                        ),
                      )
                    }}
                  />
                </div>
                <label className="flex items-center gap-1.5 pb-2 text-xs text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={item.passed}
                    disabled={
                      !isEndpointEnabled || activeDelivery.status !== 'submitted'
                    }
                    onChange={(e) => {
                      const checked = e.target.checked
                      setInspectItems(() =>
                        effectiveInspectItems.map((r, i) =>
                          i === idx ? { ...r, passed: checked } : r,
                        ),
                      )
                    }}
                  />
                  Passed
                </label>
              </div>
            ))
            )}

            <Input
              label={
                decision === 'rejected'
                  ? 'Explanatory Rejection Notes (Required)'
                  : 'Inspection Notes (Optional)'
              }
              value={inspectionNotes}
              onChange={(e) => setInspectionNotes(e.target.value)}
              placeholder={
                decision === 'rejected'
                  ? 'Describe missing items, damage, or specification defects...'
                  : 'Verified all items match contracted specifications.'
              }
              disabled={!isEndpointEnabled || activeDelivery.status !== 'submitted'}
            />

            <Button
              type="submit"
              variant={
                isEndpointEnabled && activeDelivery.status === 'submitted'
                  ? 'primary'
                  : 'outline'
              }
              size="sm"
              disabled={
                !isEndpointEnabled ||
                activeDelivery.status !== 'submitted' ||
                isMutating
              }
              isLoading={isMutating}
              leftIcon={<Lock className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {isEndpointEnabled
                ? `Submit Inspection (${decision})`
                : 'Submit Inspection (Disabled: VITE_ENABLE_DELIVERY_INTEGRATION=false)'}
            </Button>
          </form>
        )}
      </div>
    </Card>
  )
}

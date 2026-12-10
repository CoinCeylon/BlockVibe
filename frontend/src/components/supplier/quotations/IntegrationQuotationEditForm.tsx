import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSupplierQuotationDetailsRoute } from '../../../constants/routes'
import { useIntegrationQuotationEdit } from '../../../hooks/useIntegrationQuotationEdit'
import type { QuotationRecord } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import {
  formatNullableIsoTimestamp,
  formatQuotationSummaryTotal,
} from '../../../utils/quotationMappers'
import { Badge, Button, Card, CardHeader, CardTitle, Input, Textarea } from '../../ui'
import { QuotationStatusBadge } from '../../buyer/quotations/QuotationStatusBadge'
import { IntegrationQuotationDocumentsPanel } from './IntegrationQuotationDocumentsPanel'

export interface IntegrationQuotationEditFormProps {
  quotation: QuotationRecord
  linkedTender: Tender | null
  onSaved?: (updated: QuotationRecord) => void
  onCancel?: () => void
}

export function IntegrationQuotationEditForm({
  quotation,
  linkedTender,
  onSaved,
  onCancel,
}: IntegrationQuotationEditFormProps) {
  const {
    latestQuotation,
    draft,
    eligibility,
    validation,
    isSaving,
    saveError,
    saveSuccessMessage,
    conflictState,
    hasUnsavedEdits,
    updateDraftField,
    updateItem,
    appendNewItem,
    removeUnsavedItem,
    applyLatestRevisionValues,
    keepLocalEditsAgainstLatestRevision,
    applyAuthoritativeRevision,
    syncRefreshedQuotationFromServer,
    applyExtractedResultToDraft,
    applyConfirmationToState,
    saveDraft,
  } = useIntegrationQuotationEdit(quotation, linkedTender, onSaved)

  if (!draft || !latestQuotation) {
    return null
  }

  const tenderItems = linkedTender?.items ?? []

  return (
    <div className="space-y-6">
      {/* Integration Scope Banner */}
      <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
        <span className="font-semibold">Integration Draft Editor:</span> Updates persist to{' '}
        <span className="font-mono">
          PATCH /api/v1/quotations/{latestQuotation.id}
        </span>{' '}
        using complete snapshot optimistic revision control. Incomplete drafts remain allowed; blank fields save as{' '}
        <span className="font-mono">null</span>.
      </div>

      {/* Revision & Eligibility Header */}
      <Card variant="default" padding="md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <QuotationStatusBadge
                status={latestQuotation.status}
                confirmedBy={latestQuotation.confirmedBy}
                submittedAt={latestQuotation.submittedAt}
              />
              <Badge variant="blue" size="sm">
                Saved Rows: {draft.persistedItemCount}
              </Badge>
            </div>
            <p className="text-xs text-[#64748B]">
              Tender: <strong className="text-[#0F172A]">{latestQuotation.tenderReference}</strong> — {latestQuotation.tenderTitle}
            </p>
            <p className="font-mono text-[11px] text-[#64748B] break-all">
              Expected Revision Token (updated_at): {draft.expectedUpdatedAt}
            </p>
          </div>
          <div className="text-right text-xs text-[#64748B]">
            <p>Last Server Update</p>
            <p className="font-semibold text-[#0F172A]">
              {formatNullableIsoTimestamp(
                latestQuotation.updatedAt,
                'Not recorded',
              )}
            </p>
          </div>
        </div>
      </Card>

      {/* HTTP 409 Conflict Resolution Panel */}
      {conflictState && (
        <Card variant="default" padding="md" className="border-amber-300 bg-amber-50/70">
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2.5 text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="space-y-1 text-xs">
                <p className="text-sm font-bold">
                  {conflictState.kind === 'stale_revision'
                    ? 'Quotation Changed on Server — Review Before Saving'
                    : 'Quotation Save Blocked (HTTP 409 Conflict)'}
                </p>
                <p>{conflictState.message}</p>
                {conflictState.latestFetchError && (
                  <p className="font-medium text-red-700">
                    {conflictState.latestFetchError}
                  </p>
                )}
              </div>
            </div>

            {conflictState.latestQuotation && (
              <div className="rounded-xl border border-amber-200 bg-white p-3 text-xs text-[#64748B]">
                <p className="font-semibold text-[#0F172A]">
                  Latest Server Version Summary
                </p>
                <p className="mt-1">
                  Status: <strong className="text-[#0F172A]">{conflictState.latestQuotation.status}</strong> ·{' '}
                  Total: <strong className="text-[#0F172A]">{formatQuotationSummaryTotal(conflictState.latestQuotation)}</strong> ·{' '}
                  Items: <strong className="text-[#0F172A]">{conflictState.latestQuotation.backendItems?.length ?? 0}</strong>
                </p>
                <p className="mt-0.5 font-mono text-[11px] break-all">
                  Latest updated_at: {conflictState.latestQuotation.rawUpdatedAt ?? conflictState.latestQuotation.updatedAt}
                </p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {conflictState.canContinueEditing ? (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={applyLatestRevisionValues}
                    leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Load Latest Server Version
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={keepLocalEditsAgainstLatestRevision}
                  >
                    Keep My Edits &amp; Use Latest Timestamp
                  </Button>
                </>
              ) : (
                <Link to={getSupplierQuotationDetailsRoute(latestQuotation.id)}>
                  <Button type="button" variant="primary" size="sm">
                    Review Quotation Details
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </Card>
      )}

      {!eligibility.editable && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {eligibility.reason ??
              'This quotation cannot be edited in its current state.'}
          </span>
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccessMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveSuccessMessage}</span>
        </div>
      )}

      {/* Header & Commercial Terms */}
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Quotation Reference &amp; Commercial Terms</CardTitle>
        </CardHeader>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Input
            label="Supplier Name"
            placeholder="Leave blank to store null"
            value={draft.supplierName}
            onChange={(e) => updateDraftField('supplierName', e.target.value)}
            error={validation.fieldErrors.supplierName}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Quotation Reference"
            placeholder="e.g. QTN-2026-0042"
            value={draft.quotationReference}
            onChange={(e) =>
              updateDraftField('quotationReference', e.target.value)
            }
            error={validation.fieldErrors.quotationReference}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Delivery Duration (Days)"
            placeholder="1 to 3650 (optional)"
            inputMode="numeric"
            value={draft.deliveryDays}
            onChange={(e) => updateDraftField('deliveryDays', e.target.value)}
            error={validation.fieldErrors.deliveryDays}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Quotation Date"
            type="date"
            value={draft.quotationDate}
            onChange={(e) => updateDraftField('quotationDate', e.target.value)}
            error={validation.fieldErrors.quotationDate}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Valid Until"
            type="date"
            value={draft.validUntil}
            onChange={(e) => updateDraftField('validUntil', e.target.value)}
            error={validation.fieldErrors.validUntil}
            disabled={isSaving || !eligibility.editable}
          />
        </div>
        <div className="mt-4">
          <Textarea
            label="Payment Terms"
            rows={2}
            placeholder="Optional payment schedule notes (leave blank for null)"
            value={draft.paymentTerms}
            onChange={(e) => updateDraftField('paymentTerms', e.target.value)}
            error={validation.fieldErrors.paymentTerms}
            disabled={isSaving || !eligibility.editable}
          />
        </div>
      </Card>

      {/* Financial Breakdown */}
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Financial Summary (LKR)</CardTitle>
        </CardHeader>
        <p className="mb-4 text-xs text-[#64748B]">
          Enter amounts in LKR (up to 2 decimal places, converted cleanly to integer minor units). Leave blank for{' '}
          <span className="font-mono">null</span>, or enter <span className="font-mono">0</span> explicitly. When subtotal, tax, and discount are all entered, total must equal{' '}
          <span className="font-mono">subtotal + tax - discount</span>.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Subtotal (LKR)"
            placeholder="Optional"
            value={draft.subtotalRupees}
            onChange={(e) => updateDraftField('subtotalRupees', e.target.value)}
            error={validation.fieldErrors.subtotalRupees}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Tax (LKR)"
            placeholder="Optional (or 0)"
            value={draft.taxRupees}
            onChange={(e) => updateDraftField('taxRupees', e.target.value)}
            error={validation.fieldErrors.taxRupees}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Discount (LKR)"
            placeholder="Optional (or 0)"
            value={draft.discountRupees}
            onChange={(e) => updateDraftField('discountRupees', e.target.value)}
            error={validation.fieldErrors.discountRupees}
            disabled={isSaving || !eligibility.editable}
          />
          <Input
            label="Total Quoted Price (LKR)"
            placeholder="Optional"
            value={draft.totalPriceRupees}
            onChange={(e) => updateDraftField('totalPriceRupees', e.target.value)}
            error={validation.fieldErrors.totalPriceRupees}
            disabled={isSaving || !eligibility.editable}
          />
        </div>
      </Card>

      {/* Quotation Items */}
      <Card variant="default" padding="md">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <CardHeader className="mb-0">
            <CardTitle>Quotation Line Items ({draft.items.length}/100)</CardTitle>
          </CardHeader>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving || !eligibility.editable || draft.items.length >= 100}
            onClick={() => appendNewItem(null)}
            leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Append Item Row
          </Button>
        </div>

        <p className="mb-4 text-xs text-[#64748B]">
          Previously saved items can be edited in place but cannot be removed or reordered. Newly added unsaved rows may be removed before saving.
        </p>

        {validation.fieldErrors.items && (
          <p className="mb-3 text-xs font-medium text-red-600">
            {validation.fieldErrors.items}
          </p>
        )}

        {draft.items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
            No quotation items added yet. Click &ldquo;Append Item Row&rdquo; to add a line item, or save commercial terms as an incomplete draft.
          </div>
        ) : (
          <div className="space-y-4">
            {draft.items.map((item, idx) => {
              const isPersistedRow = idx < draft.persistedItemCount
              const rowErr = validation.itemErrors[idx] ?? {}

              return (
                <div
                  key={item.existingServerItemId ?? `new-item-${idx}`}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0F172A]">
                        Item #{idx + 1}
                      </span>
                      <Badge
                        variant={isPersistedRow ? 'blue' : 'emerald'}
                        size="sm"
                      >
                        {isPersistedRow ? 'Saved Position (Fixed)' : 'New Unsaved Row'}
                      </Badge>
                    </div>
                    {!isPersistedRow ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSaving || !eligibility.editable}
                        onClick={() => removeUnsavedItem(idx)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Remove Row
                      </Button>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">
                        Removal &amp; reordering disabled
                      </span>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <div className="sm:col-span-2 lg:col-span-1">
                      <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                        Linked Tender Item (Optional)
                      </label>
                      <select
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#059669] focus:outline-none"
                        value={item.tenderItemId ?? ''}
                        disabled={isSaving || !eligibility.editable}
                        onChange={(e) =>
                          updateItem(
                            idx,
                            'tenderItemId',
                            e.target.value ? e.target.value : null,
                          )
                        }
                      >
                        <option value="">Unlinked / Custom Line Item</option>
                        {tenderItems.map((tItem) => (
                          <option key={tItem.id} value={tItem.id}>
                            {tItem.name} (Req qty: {tItem.quantity} {tItem.unit})
                          </option>
                        ))}
                      </select>
                      {rowErr.tenderItemId && (
                        <p className="mt-1 text-xs text-red-600">
                          {rowErr.tenderItemId}
                        </p>
                      )}
                    </div>

                    <Input
                      label="Description / Offered Item"
                      placeholder="Product description (optional)"
                      value={item.description}
                      onChange={(e) =>
                        updateItem(idx, 'description', e.target.value)
                      }
                      error={rowErr.description}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Quantity"
                      placeholder="1 to 1,000,000 (optional)"
                      inputMode="numeric"
                      value={item.quantity}
                      onChange={(e) =>
                        updateItem(idx, 'quantity', e.target.value)
                      }
                      error={rowErr.quantity}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Unit Price (LKR)"
                      placeholder="Optional"
                      value={item.unitPriceRupees}
                      onChange={(e) =>
                        updateItem(idx, 'unitPriceRupees', e.target.value)
                      }
                      error={rowErr.unitPriceRupees}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Line Total (LKR)"
                      placeholder="Must equal qty × unit price if set"
                      value={item.lineTotalRupees}
                      onChange={(e) =>
                        updateItem(idx, 'lineTotalRupees', e.target.value)
                      }
                      error={rowErr.lineTotalRupees}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Warranty (Months)"
                      placeholder="0 to 120 (optional)"
                      inputMode="numeric"
                      value={item.warrantyMonths}
                      onChange={(e) =>
                        updateItem(idx, 'warrantyMonths', e.target.value)
                      }
                      error={rowErr.warrantyMonths}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Brand"
                      placeholder="Optional"
                      value={item.brand}
                      onChange={(e) => updateItem(idx, 'brand', e.target.value)}
                      error={rowErr.brand}
                      disabled={isSaving || !eligibility.editable}
                    />

                    <Input
                      label="Model"
                      placeholder="Optional"
                      value={item.model}
                      onChange={(e) => updateItem(idx, 'model', e.target.value)}
                      error={rowErr.model}
                      disabled={isSaving || !eligibility.editable}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* Private PDF Documents, AI Extraction & Confirmation */}
      <IntegrationQuotationDocumentsPanel
        quotation={latestQuotation}
        linkedTender={linkedTender}
        expectedUpdatedAtOverride={draft.expectedUpdatedAt}
        hasUnsavedEdits={hasUnsavedEdits}
        onRevisionUpdated={(quotationUpdatedAt) => {
          applyAuthoritativeRevision(quotationUpdatedAt)
        }}
        onQuotationRefreshedAfterConflict={(latest) => {
          syncRefreshedQuotationFromServer(latest)
        }}
        onApplyExtractionToDraft={(result) => {
          applyExtractedResultToDraft(result)
        }}
        onConfirmed={(result) => {
          applyConfirmationToState(result)
          onSaved?.({
            ...latestQuotation,
            confirmedBy: result.confirmedBy,
            updatedAt: result.quotationUpdatedAt,
            rawUpdatedAt: result.quotationUpdatedAt,
          })
        }}
      />

      {/* Unsupported Stage Notice & Save Actions */}
      <Card variant="muted" padding="md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 text-xs text-[#64748B]">
            <p className="font-semibold text-[#0F172A]">
              Actions Still Pending Future Backend Stages
            </p>
            <p>
              Final sealed bid submission, bid commitment generation, Midnight proof submission, cancellation, and draft deletion remain disabled in Integration Mode.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isSaving}
                onClick={onCancel}
              >
                Back to Details
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled
              title="Final quotation submission and bid commitments await future backend stages."
            >
              Submit Final (Pending API)
            </Button>
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={isSaving}
              disabled={isSaving || !eligibility.editable || Boolean(conflictState)}
              onClick={() => void saveDraft()}
              leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              Save Quotation Draft
            </Button>
          </div>
        </div>
      </Card>
    </div>
  )
}

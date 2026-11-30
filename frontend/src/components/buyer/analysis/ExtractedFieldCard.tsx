import { CheckCircle2, Edit3 } from 'lucide-react'
import { useState } from 'react'
import type {
  ExtractedFieldKey,
  ExtractedFieldRecord,
  FieldReviewStatus,
} from '../../../types/analysis'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button } from '../../ui'
import type { BadgeVariant } from '../../ui'
import { ConfidenceIndicator } from './ConfidenceIndicator'
import { FieldReviewForm } from './FieldReviewForm'

export interface ExtractedFieldCardProps {
  field: ExtractedFieldRecord
  isBusy: boolean
  onConfirmOrEdit: (
    fieldKey: ExtractedFieldKey,
    reviewedValue: string | number,
    reviewStatus: FieldReviewStatus,
    reviewNote?: string,
  ) => Promise<void>
}

const REVIEW_BADGE_MAP: Record<FieldReviewStatus, BadgeVariant> = {
  Unreviewed: 'amber',
  Confirmed: 'emerald',
  Corrected: 'blue',
}

function formatFieldValue(
  value: string | number | null,
  dataType: ExtractedFieldRecord['expectedDataType'],
): string {
  if (value === null || String(value).trim() === '') {
    return 'Missing / Not Extracted'
  }
  if (dataType === 'currency_lkr' && typeof value === 'number') {
    return formatLkr(value)
  }
  if (dataType === 'duration_days') {
    return `${value} days`
  }
  if (dataType === 'duration_years') {
    return `${value} ${Number(value) === 1 ? 'year' : 'years'}`
  }
  return String(value)
}

export function ExtractedFieldCard({
  field,
  isBusy,
  onConfirmOrEdit,
}: ExtractedFieldCardProps) {
  const [isEditing, setIsEditing] = useState(false)

  const activeValue = field.reviewedValue ?? field.originalExtractedValue
  const isMissing =
    activeValue === null || String(activeValue).trim() === ''

  const handleConfirm = async () => {
    if (isMissing) {
      setIsEditing(true)
      return
    }
    await onConfirmOrEdit(field.key, activeValue, 'Confirmed')
  }

  const handleSaveCorrection = async (
    nextVal: string | number,
    note?: string,
  ) => {
    await onConfirmOrEdit(field.key, nextVal, 'Corrected', note)
    setIsEditing(false)
  }

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#0F172A]">{field.label}</span>
            <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] text-[#64748B]">
              {field.expectedDataType}
            </span>
          </div>
          <p
            className={`mt-1.5 text-sm font-semibold ${
              isMissing ? 'text-amber-700 italic' : 'text-[#0F172A]'
            }`}
          >
            {formatFieldValue(activeValue, field.expectedDataType)}
          </p>
          {field.reviewStatus === 'Corrected' && (
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Original extracted:{' '}
              {formatFieldValue(
                field.originalExtractedValue,
                field.expectedDataType,
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <ConfidenceIndicator confidenceScore={field.confidenceScore} />
          <Badge variant={REVIEW_BADGE_MAP[field.reviewStatus]} size="sm">
            {field.reviewStatus}
          </Badge>
        </div>
      </div>

      {(field.sourceDocumentReference || field.reviewNote) && (
        <div className="mt-2 space-y-0.5 text-[11px] text-[#64748B]">
          {field.sourceDocumentReference && (
            <p>Source: {field.sourceDocumentReference}</p>
          )}
          {field.reviewNote && (
            <p className="text-[#2563EB]">Note: {field.reviewNote}</p>
          )}
        </div>
      )}

      {!isEditing && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isBusy}
            onClick={() => setIsEditing(true)}
            leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {isMissing ? 'Enter Value' : 'Edit / Correct'}
          </Button>
          {field.reviewStatus !== 'Confirmed' && !isMissing && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void handleConfirm()}
              leftIcon={
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#10B981]"
                  aria-hidden="true"
                />
              }
            >
              Confirm
            </Button>
          )}
        </div>
      )}

      {isEditing && (
        <FieldReviewForm
          field={field}
          isBusy={isBusy}
          onSave={(val, note) => void handleSaveCorrection(val, note)}
          onCancel={() => setIsEditing(false)}
        />
      )}
    </div>
  )
}

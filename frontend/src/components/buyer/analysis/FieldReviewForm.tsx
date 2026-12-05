import { Check, X } from 'lucide-react'
import { useState } from 'react'
import type { ExtractedFieldRecord } from '../../../types/analysis'
import { validateReviewedFieldInput } from '../../../utils/analysisValidation'
import { Button, Input } from '../../ui'

export interface FieldReviewFormProps {
  field: ExtractedFieldRecord
  isBusy: boolean
  onSave: (value: string | number, note?: string) => void
  onCancel: () => void
}

export function FieldReviewForm({
  field,
  isBusy,
  onSave,
  onCancel,
}: FieldReviewFormProps) {
  const initial = field.reviewedValue ?? field.originalExtractedValue
  const [valueInput, setValueInput] = useState(
    initial === null ? '' : String(initial),
  )
  const [noteInput, setNoteInput] = useState(field.reviewNote ?? '')
  const [error, setError] = useState<string | null>(null)

  const handleSave = () => {
    const validationError = validateReviewedFieldInput(
      valueInput,
      field.expectedDataType,
    )
    if (validationError) {
      setError(validationError)
      return
    }

    const isNumericType =
      field.expectedDataType === 'number' ||
      field.expectedDataType === 'currency_lkr' ||
      field.expectedDataType === 'duration_days' ||
      field.expectedDataType === 'duration_years'

    const parsedValue = isNumericType
      ? Number(valueInput.trim())
      : valueInput.trim()

    onSave(parsedValue, noteInput.trim() || undefined)
  }

  return (
    <div className="mt-3 space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-3">
      <Input
        label={`Correct "${field.label}"`}
        type={
          field.expectedDataType === 'date'
            ? 'date'
            : field.expectedDataType === 'number' ||
                field.expectedDataType === 'currency_lkr' ||
                field.expectedDataType === 'duration_days' ||
                field.expectedDataType === 'duration_years'
              ? 'number'
              : 'text'
        }
        value={valueInput}
        onChange={(e) => {
          setValueInput(e.target.value)
          setError(null)
        }}
        error={error ?? undefined}
      />

      <Input
        label="Reviewer Note (Optional)"
        placeholder="Reason for correction..."
        value={noteInput}
        onChange={(e) => setNoteInput(e.target.value)}
      />

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onCancel}
          leftIcon={<X className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          isLoading={isBusy}
          onClick={handleSave}
          leftIcon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Save Correction
        </Button>
      </div>
    </div>
  )
}

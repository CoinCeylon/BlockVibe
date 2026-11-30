import type { ExtractedFieldDataType } from '../types/analysis'

export function validateReviewedFieldInput(
  value: string,
  dataType: ExtractedFieldDataType,
): string | null {
  const trimmed = value.trim()

  if (!trimmed) {
    return 'Enter a value before saving a correction.'
  }

  if (
    dataType === 'number' ||
    dataType === 'currency_lkr' ||
    dataType === 'duration_days' ||
    dataType === 'duration_years'
  ) {
    const numeric = Number(trimmed)
    if (!Number.isFinite(numeric) || numeric < 0) {
      return 'Enter a valid non-negative numeric value.'
    }
    if (dataType === 'number' && numeric <= 0) {
      return 'Quantity must be greater than 0.'
    }
  }

  if (dataType === 'date') {
    const timestamp = new Date(trimmed).getTime()
    if (Number.isNaN(timestamp)) {
      return 'Enter a valid date (YYYY-MM-DD).'
    }
  }

  return null
}

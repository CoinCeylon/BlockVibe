import type {
  IntegrationQuotationEditDraft,
  IntegrationQuotationEditItem,
} from '../types/quotation'
import {
  MAX_SAFE_INTEGER_MINOR,
  nullableNonNegativeRupeesToMinorUnits,
} from './money'

export interface IntegrationQuotationItemFieldErrors {
  tenderItemId?: string
  description?: string
  quantity?: string
  unitPriceRupees?: string
  lineTotalRupees?: string
  brand?: string
  model?: string
  warrantyMonths?: string
  specifications?: string
}

export interface IntegrationQuotationEditValidationResult {
  isValid: boolean
  formError: string | null
  fieldErrors: Partial<{
    expectedUpdatedAt: string
    supplierName: string
    quotationReference: string
    quotationDate: string
    validUntil: string
    deliveryDays: string
    paymentTerms: string
    subtotalRupees: string
    taxRupees: string
    discountRupees: string
    totalPriceRupees: string
    items: string
  }>
  itemErrors: Record<number, IntegrationQuotationItemFieldErrors>
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const INTEGER_PATTERN = /^-?\d+$/

function parseOptionalInt(
  raw: string,
  label: string,
  min: number,
  max: number,
): { value: number | null; error?: string } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { value: null }
  }
  if (!INTEGER_PATTERN.test(trimmed)) {
    return { value: null, error: `${label} must be a whole number.` }
  }
  const parsed = Number(trimmed)
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    return {
      value: null,
      error: `${label} must be an integer between ${min} and ${max}.`,
    }
  }
  return { value: parsed }
}

function isValidIsoDateOnly(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) {
    return false
  }
  const [y, m, d] = value.split('-').map(Number)
  const check = new Date(Date.UTC(y, m - 1, d))
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  )
}

function parseOptionalMinor(
  raw: string,
  label: string,
): { value: number | null; error?: string } {
  try {
    return { value: nullableNonNegativeRupeesToMinorUnits(raw, label) }
  } catch (err) {
    return {
      value: null,
      error: err instanceof Error ? err.message : `${label} is invalid.`,
    }
  }
}

export function validateIntegrationQuotationDraft(
  draft: IntegrationQuotationEditDraft,
  allowedTenderItemIds?: Set<string> | null,
): IntegrationQuotationEditValidationResult {
  const fieldErrors: IntegrationQuotationEditValidationResult['fieldErrors'] = {}
  const itemErrors: Record<number, IntegrationQuotationItemFieldErrors> = {}

  if (!draft.expectedUpdatedAt || !draft.expectedUpdatedAt.trim()) {
    fieldErrors.expectedUpdatedAt =
      'Latest quotation revision timestamp (updated_at) is required. Reload the quotation before saving.'
  }

  const trimmedSupplierName = draft.supplierName.trim()
  if (trimmedSupplierName.length > 200) {
    fieldErrors.supplierName = 'Supplier name cannot exceed 200 characters.'
  }

  const trimmedRef = draft.quotationReference.trim()
  if (trimmedRef.length > 100) {
    fieldErrors.quotationReference =
      'Quotation reference cannot exceed 100 characters.'
  }

  const trimmedQuotationDate = draft.quotationDate.trim()
  if (trimmedQuotationDate && !isValidIsoDateOnly(trimmedQuotationDate)) {
    fieldErrors.quotationDate = 'Quotation date must use YYYY-MM-DD format.'
  }

  const trimmedValidUntil = draft.validUntil.trim()
  if (trimmedValidUntil && !isValidIsoDateOnly(trimmedValidUntil)) {
    fieldErrors.validUntil = 'Valid until date must use YYYY-MM-DD format.'
  }

  if (
    trimmedQuotationDate &&
    trimmedValidUntil &&
    isValidIsoDateOnly(trimmedQuotationDate) &&
    isValidIsoDateOnly(trimmedValidUntil) &&
    trimmedValidUntil < trimmedQuotationDate
  ) {
    fieldErrors.validUntil =
      'Validity date must not precede the quotation date.'
  }

  const parsedDeliveryDays = parseOptionalInt(
    draft.deliveryDays,
    'Delivery duration',
    1,
    3650,
  )
  if (parsedDeliveryDays.error) {
    fieldErrors.deliveryDays = parsedDeliveryDays.error
  }

  if (draft.paymentTerms.trim().length > 4000) {
    fieldErrors.paymentTerms = 'Payment terms cannot exceed 4000 characters.'
  }

  if (draft.items.length > 100) {
    fieldErrors.items = 'Quotations support at most 100 items.'
  }

  if (draft.items.length < draft.persistedItemCount) {
    fieldErrors.items =
      'Removing previously saved quotation items is not supported by the backend.'
  }

  const parsedLineTotals: Array<number | null> = []

  draft.items.forEach((item: IntegrationQuotationEditItem, idx: number) => {
    const rowErr: IntegrationQuotationItemFieldErrors = {}

    if (
      item.tenderItemId &&
      allowedTenderItemIds &&
      allowedTenderItemIds.size > 0 &&
      !allowedTenderItemIds.has(item.tenderItemId)
    ) {
      rowErr.tenderItemId =
        'Selected tender item reference does not belong to this tender.'
    }

    if (item.description.trim().length > 4000) {
      rowErr.description = 'Description cannot exceed 4000 characters.'
    }

    if (item.brand.trim().length > 100) {
      rowErr.brand = 'Brand cannot exceed 100 characters.'
    }

    if (item.model.trim().length > 150) {
      rowErr.model = 'Model cannot exceed 150 characters.'
    }

    const parsedQty = parseOptionalInt(item.quantity, 'Quantity', 1, 1_000_000)
    if (parsedQty.error) {
      rowErr.quantity = parsedQty.error
    }

    const parsedWarranty = parseOptionalInt(
      item.warrantyMonths,
      'Warranty (months)',
      0,
      120,
    )
    if (parsedWarranty.error) {
      rowErr.warrantyMonths = parsedWarranty.error
    }

    const parsedUnitMinor = parseOptionalMinor(
      item.unitPriceRupees,
      'Unit price',
    )
    if (parsedUnitMinor.error) {
      rowErr.unitPriceRupees = parsedUnitMinor.error
    }

    const parsedLineTotalMinor = parseOptionalMinor(
      item.lineTotalRupees,
      'Line total',
    )
    if (parsedLineTotalMinor.error) {
      rowErr.lineTotalRupees = parsedLineTotalMinor.error
    }

    if (
      parsedQty.value !== null &&
      parsedUnitMinor.value !== null &&
      !rowErr.quantity &&
      !rowErr.unitPriceRupees
    ) {
      const calcLineBig =
        BigInt(parsedQty.value) * BigInt(parsedUnitMinor.value)
      if (calcLineBig > BigInt(MAX_SAFE_INTEGER_MINOR)) {
        rowErr.lineTotalRupees =
          'Calculated line total exceeds the supported safe integer range.'
      } else if (
        parsedLineTotalMinor.value !== null &&
        !rowErr.lineTotalRupees &&
        BigInt(parsedLineTotalMinor.value) !== calcLineBig
      ) {
        rowErr.lineTotalRupees =
          'Line total does not match quantity × unit price.'
      }
    }

    const nonEmptySpecCount = item.specifications.filter(
      (entry) => entry.key.trim().length > 0,
    ).length
    if (nonEmptySpecCount > 50) {
      rowErr.specifications = 'At most 50 specification keys are supported.'
    }

    parsedLineTotals.push(parsedLineTotalMinor.value)

    if (Object.keys(rowErr).length > 0) {
      itemErrors[idx] = rowErr
    }
  })

  const parsedSubtotal = parseOptionalMinor(draft.subtotalRupees, 'Subtotal')
  if (parsedSubtotal.error) {
    fieldErrors.subtotalRupees = parsedSubtotal.error
  }

  const parsedTax = parseOptionalMinor(draft.taxRupees, 'Tax')
  if (parsedTax.error) {
    fieldErrors.taxRupees = parsedTax.error
  }

  const parsedDiscount = parseOptionalMinor(draft.discountRupees, 'Discount')
  if (parsedDiscount.error) {
    fieldErrors.discountRupees = parsedDiscount.error
  }

  const parsedTotal = parseOptionalMinor(draft.totalPriceRupees, 'Total price')
  if (parsedTotal.error) {
    fieldErrors.totalPriceRupees = parsedTotal.error
  }

  if (
    draft.items.length > 0 &&
    parsedLineTotals.every((val) => val !== null) &&
    Object.values(itemErrors).every((r) => !r.lineTotalRupees)
  ) {
    let calculatedSubtotalBig = 0n
    for (const val of parsedLineTotals) {
      calculatedSubtotalBig += BigInt(val as number)
    }

    if (calculatedSubtotalBig > BigInt(MAX_SAFE_INTEGER_MINOR)) {
      fieldErrors.subtotalRupees =
        'Calculated subtotal exceeds the supported safe integer range.'
    } else if (
      parsedSubtotal.value !== null &&
      !fieldErrors.subtotalRupees &&
      BigInt(parsedSubtotal.value) !== calculatedSubtotalBig
    ) {
      fieldErrors.subtotalRupees =
        'Subtotal does not match the sum of quotation item line totals.'
    }
  }

  if (
    parsedSubtotal.value !== null &&
    parsedTax.value !== null &&
    parsedDiscount.value !== null &&
    !fieldErrors.subtotalRupees &&
    !fieldErrors.taxRupees &&
    !fieldErrors.discountRupees
  ) {
    const calculatedTotalBig =
      BigInt(parsedSubtotal.value) +
      BigInt(parsedTax.value) -
      BigInt(parsedDiscount.value)

    if (
      calculatedTotalBig < 0n ||
      calculatedTotalBig > BigInt(MAX_SAFE_INTEGER_MINOR)
    ) {
      fieldErrors.totalPriceRupees =
        'Calculated total (subtotal + tax - discount) is outside the supported nonnegative safe integer range.'
    } else if (
      parsedTotal.value !== null &&
      !fieldErrors.totalPriceRupees &&
      BigInt(parsedTotal.value) !== calculatedTotalBig
    ) {
      fieldErrors.totalPriceRupees =
        'Quotation total does not equal subtotal + tax - discount.'
    }
  }

  const hasAnyError =
    Object.keys(fieldErrors).length > 0 || Object.keys(itemErrors).length > 0

  return {
    isValid: !hasAnyError,
    formError: hasAnyError
      ? 'Please correct the highlighted validation errors before saving your quotation draft.'
      : null,
    fieldErrors,
    itemErrors,
  }
}

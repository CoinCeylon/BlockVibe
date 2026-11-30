import type { DeliveredItemRecord, DeliveryRecord } from '../types/delivery'

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const

export const MAX_EVIDENCE_FILE_BYTES = 10 * 1024 * 1024

export function hasPartialDeliveryQuantity(items: DeliveredItemRecord[]): boolean {
  return items.some((item) => item.deliveredQuantity < item.requiredQuantity)
}

export function validateDeliveredItemsStep(
  items: DeliveredItemRecord[],
): Record<string, string> {
  const errors: Record<string, string> = {}

  if (items.length === 0) {
    errors.items = 'At least one awarded product must be listed.'
    return errors
  }

  items.forEach((item, index) => {
    if (!item.deliveredProductName.trim()) {
      errors[`item_${index}_name`] = 'Delivered product name is required.'
    }
    if (!item.deliveredBrandAndModel.trim()) {
      errors[`item_${index}_brand`] = 'Brand and model must be specified.'
    }
    if (!Number.isFinite(item.deliveredQuantity) || item.deliveredQuantity <= 0) {
      errors[`item_${index}_qty`] =
        'Delivered quantity must be greater than zero.'
    }
    if (!item.deliveredSpecs.trim()) {
      errors[`item_${index}_specs`] = 'Technical specifications summary is required.'
    }
    if (!item.warrantyDuration.trim()) {
      errors[`item_${index}_warranty`] = 'Warranty duration is required.'
    }
  })

  return errors
}

export function validateDeliveryInfoStep(
  delivery: Pick<
    DeliveryRecord,
    | 'actualDeliveryDate'
    | 'deliveryLocation'
    | 'deliveryMethod'
    | 'deliveryContactPerson'
    | 'deliveryReference'
  >,
): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!delivery.actualDeliveryDate?.trim()) {
    errors.actualDeliveryDate = 'Actual delivery date is required.'
  }
  if (!delivery.deliveryLocation.trim()) {
    errors.deliveryLocation = 'Delivery destination is required.'
  }
  if (!delivery.deliveryMethod.trim()) {
    errors.deliveryMethod = 'Delivery method is required.'
  }
  if (!delivery.deliveryContactPerson.trim()) {
    errors.deliveryContactPerson = 'Delivery contact person is required.'
  }
  if (!delivery.deliveryReference.trim()) {
    errors.deliveryReference = 'Delivery reference is required.'
  }

  return errors
}

export function validateEvidenceFile(file: File): string | null {
  if (file.size > MAX_EVIDENCE_FILE_BYTES) {
    return `"${file.name}" exceeds the 10 MB metadata preview limit.`
  }
  const hasAllowedExt = /\.(pdf|png|jpe?g|webp)$/i.test(file.name)
  const hasAllowedType = ALLOWED_EVIDENCE_MIME_TYPES.includes(
    file.type as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number],
  )
  if (!hasAllowedType && !hasAllowedExt) {
    return `"${file.name}" must be a PDF, PNG, JPG, or WEBP file.`
  }
  return null
}

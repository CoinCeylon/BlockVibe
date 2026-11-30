import type { QuotationRecord } from '../types/quotation'
import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
} from '../types/verification'

/**
 * Computes a deterministic local hex fingerprint for quotation snapshot fields.
 * Clearly labelled as browser-side local comparison—NOT a Midnight on-chain commitment.
 */
export function computeLocalQuotationHash(
  quotationReference: string,
  snapshot: QuotationSnapshotValues,
): string {
  const payload = JSON.stringify({
    ref: quotationReference,
    totalAmountLkr: snapshot.totalAmountLkr,
    warrantyYears: snapshot.warrantyYears,
    deliveryDays: snapshot.deliveryDays,
    quantity: snapshot.quantity,
  })

  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i)
    h1 ^= ch
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= ch + i
    h2 = Math.imul(h2, 0x85ebca6b)
  }

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0')
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0')
  return `local-fnv-${part1}${part2}`
}

export function extractQuotationSnapshot(
  quotation: QuotationRecord,
): QuotationSnapshotValues {
  return {
    totalAmountLkr: quotation.pricing.totalAmount,
    warrantyYears: quotation.eligibilityDeclarations.offeredWarrantyYears,
    deliveryDays: quotation.deliveryTerms.deliveryDays,
    quantity: quotation.items[0]?.quantity ?? 0,
  }
}

export function createIntegrityRecordFromQuotation(
  quotation: QuotationRecord,
  checked = true,
): QuotationIntegrityRecord {
  const originalSnapshot = extractQuotationSnapshot(quotation)
  const originalLocalHash = computeLocalQuotationHash(
    quotation.quotationReference,
    originalSnapshot,
  )

  return {
    quotationId: quotation.id,
    quotationReference: quotation.quotationReference,
    submissionReference: quotation.submissionReference,
    tenderId: quotation.tenderId,
    originalLocalHash,
    currentLocalHash: originalLocalHash,
    commitmentRegistrationStatus: 'Not Registered on Midnight (Demo Mode)',
    integrityStatus: checked ? 'Intact (Local Hash Match)' : 'Unchecked',
    originalSnapshot,
    demoModifiedSnapshot: null,
    checkedAt: quotation.updatedAt || quotation.createdAt,
  }
}

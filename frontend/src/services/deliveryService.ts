import { buildDeliveredItemsFromContract } from '../data/mockDeliveries'
import type {
  DeliveredItemRecord,
  DeliveryEvidenceMetadata,
  DeliveryRecord,
} from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import type { QuotationRecord } from '../types/quotation'
import type { Tender } from '../types/tender'
import {
  canCreateDeliveryForContract,
  canSubmitDelivery,
} from '../utils/deliveryStateMachine'
import {
  hasPartialDeliveryQuantity,
  validateDeliveredItemsStep,
  validateDeliveryInfoStep,
} from '../utils/deliveryValidation'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 180): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export interface DeliveryDraftPayload {
  contractId: string
  supplierId: string
  actualDeliveryDate: string
  deliveryLocation: string
  deliveryMethod: string
  deliveryContactPerson: string
  deliveryReference: string
  trackingReference: string
  additionalNotes: string
  items: DeliveredItemRecord[]
  evidence: DeliveryEvidenceMetadata[]
}

export interface ContractDeliveryContext {
  tender: Tender
  winningQuote: QuotationRecord
  escrow: EscrowRecord | null
  existingDelivery: DeliveryRecord | null
  accessDenied: boolean
}

export async function getBuyerDeliveries(): Promise<DeliveryRecord[]> {
  await simulateDelay(150)
  const { deliveries, escrows } = getProcurementStoreState()
  return deliveries
    .map((d) => {
      const escrow = escrows.find((e) => e.tenderId === d.tenderId)
      return escrow ? { ...d, escrowId: escrow.id, paymentStatus: escrow.status } : d
    })
    .sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
}

export async function getSupplierDeliveries(
  supplierId: string,
): Promise<DeliveryRecord[]> {
  await simulateDelay(150)
  const { deliveries, escrows } = getProcurementStoreState()
  return deliveries
    .filter((d) => d.supplierId === supplierId)
    .map((d) => {
      const escrow = escrows.find((e) => e.tenderId === d.tenderId)
      return escrow ? { ...d, escrowId: escrow.id, paymentStatus: escrow.status } : d
    })
    .sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
}

export async function getDeliveryById(
  deliveryId: string,
): Promise<{ delivery: DeliveryRecord | null; escrow: EscrowRecord | null }> {
  await simulateDelay(130)
  const { deliveries, escrows } = getProcurementStoreState()
  const found = deliveries.find((d) => d.id === deliveryId) ?? null
  if (!found) {
    return { delivery: null, escrow: null }
  }
  const escrow = escrows.find((e) => e.tenderId === found.tenderId) ?? null
  return {
    delivery: escrow
      ? { ...found, escrowId: escrow.id, paymentStatus: escrow.status }
      : found,
    escrow,
  }
}

export async function getSupplierDeliveryById(
  deliveryId: string,
  supplierId: string,
): Promise<{
  delivery: DeliveryRecord | null
  escrow: EscrowRecord | null
  accessDenied: boolean
}> {
  const result = await getDeliveryById(deliveryId)
  if (!result.delivery) {
    return { delivery: null, escrow: null, accessDenied: false }
  }
  if (result.delivery.supplierId !== supplierId) {
    return { delivery: null, escrow: null, accessDenied: true }
  }
  return { ...result, accessDenied: false }
}

export async function getContractDeliveryPrepContext(
  contractId: string,
  supplierId: string,
): Promise<ContractDeliveryContext | null> {
  await simulateDelay(140)
  const { tenders, quotations, escrows, deliveries } = getProcurementStoreState()
  const tender = tenders.find((t) => t.id === contractId)
  if (!tender) return null

  const eligibility = canCreateDeliveryForContract(tender.status)
  if (!eligibility.allowed) return null

  const winningQuote = quotations.find(
    (q) => q.tenderId === tender.id && q.status === 'Awarded',
  )
  if (!winningQuote) return null

  if (winningQuote.supplierId !== supplierId) {
    return {
      tender,
      winningQuote,
      escrow: null,
      existingDelivery: null,
      accessDenied: true,
    }
  }

  const escrow = escrows.find((e) => e.tenderId === tender.id) ?? null
  const existingDelivery =
    deliveries.find((d) => d.contractId === tender.id) ?? null

  return {
    tender,
    winningQuote,
    escrow,
    existingDelivery,
    accessDenied: false,
  }
}

function buildGeneratedDeliveryRef(
  tenderReference: string,
  submissionCount: number,
  customRef: string,
): string {
  const trimmed = customRef.trim()
  if (trimmed) return trimmed
  const base = `DEL-${tenderReference}`
  return submissionCount > 0 ? `${base}-R${submissionCount + 1}` : base
}

export async function createDeliveryDraft(
  payload: DeliveryDraftPayload,
  actorName: string,
): Promise<DeliveryRecord> {
  return saveDeliveryRecord(payload, actorName, 'Draft')
}

export async function updateDeliveryDraft(
  payload: DeliveryDraftPayload,
  actorName: string,
): Promise<DeliveryRecord> {
  return saveDeliveryRecord(payload, actorName, 'Draft')
}

export async function submitDelivery(
  payload: DeliveryDraftPayload,
  actorName: string,
): Promise<DeliveryRecord> {
  const itemErrors = validateDeliveredItemsStep(payload.items)
  if (Object.keys(itemErrors).length > 0) {
    throw new Error(Object.values(itemErrors)[0])
  }
  const infoErrors = validateDeliveryInfoStep({
    actualDeliveryDate: payload.actualDeliveryDate,
    deliveryLocation: payload.deliveryLocation,
    deliveryMethod: payload.deliveryMethod,
    deliveryContactPerson: payload.deliveryContactPerson,
    deliveryReference: payload.deliveryReference,
  })
  if (Object.keys(infoErrors).length > 0) {
    throw new Error(Object.values(infoErrors)[0])
  }
  if (payload.evidence.length === 0) {
    throw new Error(
      'Attach at least one supporting handover document (e.g., Delivery Note) before submitting.',
    )
  }

  return saveDeliveryRecord(payload, actorName, 'Awaiting Inspection')
}

async function saveDeliveryRecord(
  payload: DeliveryDraftPayload,
  actorName: string,
  targetStatus: 'Draft' | 'Awaiting Inspection',
): Promise<DeliveryRecord> {
  await simulateDelay(240)
  const now = new Date().toISOString()
  let savedRecord: DeliveryRecord | null = null

  updateProcurementStoreState((prev) => {
    const tender = prev.tenders.find((t) => t.id === payload.contractId)
    if (!tender) {
      throw new Error('Awarded contract tender record not found.')
    }

    const contractCheck = canCreateDeliveryForContract(tender.status)
    if (!contractCheck.allowed) {
      throw new Error(contractCheck.reason)
    }

    const winningQuote = prev.quotations.find(
      (q) =>
        q.tenderId === tender.id &&
        q.status === 'Awarded' &&
        q.supplierId === payload.supplierId,
    )
    if (!winningQuote) {
      throw new Error(
        'Only the authorized winning supplier can prepare a delivery for this contract.',
      )
    }

    const escrow = prev.escrows.find((e) => e.tenderId === tender.id) ?? null
    const existing = prev.deliveries.find((d) => d.contractId === tender.id)

    if (existing) {
      const submitCheck = canSubmitDelivery(existing)
      if (!submitCheck.allowed) {
        throw new Error(submitCheck.reason)
      }
    }

    const prevCount = existing?.submissionCount ?? 0
    const nextCount =
      targetStatus === 'Awaiting Inspection' ? prevCount + 1 : prevCount
    const deliveryRef = buildGeneratedDeliveryRef(
      tender.reference,
      prevCount,
      payload.deliveryReference,
    )

    const partialWarning = hasPartialDeliveryQuantity(payload.items)

    const baseItems =
      payload.items.length > 0
        ? payload.items
        : buildDeliveredItemsFromContract(tender, winningQuote)

    const nextRecord: DeliveryRecord = {
      id: existing?.id ?? `delivery-${tender.id}`,
      deliveryReference: deliveryRef,
      contractId: tender.id,
      contractReference: `CTR-${tender.reference}`,
      tenderId: tender.id,
      tenderReference: tender.reference,
      tenderTitle: tender.title,
      quotationId: winningQuote.id,
      quotationReference: winningQuote.quotationReference,
      buyerId: 'demo-buyer-001',
      buyerName: tender.contactPerson || 'Nadia Perera',
      purchasingOrganization: tender.organizationName,
      supplierId: winningQuote.supplierId,
      supplierName: winningQuote.supplierInfo.organizationName,
      expectedDeliveryDate: winningQuote.deliveryTerms.proposedDeliveryDate,
      actualDeliveryDate: payload.actualDeliveryDate || null,
      deliveryLocation: payload.deliveryLocation.trim(),
      deliveryMethod: payload.deliveryMethod.trim(),
      deliveryContactPerson: payload.deliveryContactPerson.trim(),
      trackingReference: payload.trackingReference.trim(),
      additionalNotes: payload.additionalNotes.trim(),
      items: baseItems.map((item) => ({ ...item })),
      evidence: payload.evidence.map((ev) => ({ ...ev })),
      status: targetStatus,
      escrowId: escrow?.id ?? null,
      paymentStatus: escrow?.status ?? 'Awaiting Funding',
      hasPartialQuantityWarning: partialWarning,
      submissionCount: nextCount,
      submittedAt:
        targetStatus === 'Awaiting Inspection' ? now : (existing?.submittedAt ?? null),
      inspectedAt: targetStatus === 'Awaiting Inspection' ? null : (existing?.inspectedAt ?? null),
      acceptedAt: null,
      acceptedBy: null,
      rejectedAt:
        targetStatus === 'Awaiting Inspection' ? null : (existing?.rejectedAt ?? null),
      rejectionReason:
        targetStatus === 'Awaiting Inspection'
          ? null
          : (existing?.rejectionReason ?? null),
      correctiveActionRequest:
        targetStatus === 'Awaiting Inspection'
          ? null
          : (existing?.correctiveActionRequest ?? null),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    }

    const nextDeliveries = existing
      ? prev.deliveries.map((d) => (d.id === existing.id ? nextRecord : d))
      : [nextRecord, ...prev.deliveries]

    const nextInspections =
      targetStatus === 'Awaiting Inspection'
        ? prev.inspections.filter((i) => i.deliveryId !== nextRecord.id)
        : prev.inspections

    const nextAuditRecords =
      targetStatus === 'Awaiting Inspection'
        ? [
            {
              id: `aud-${Date.now()}-delsub`,
              tenderId: tender.id,
              tenderReference: tender.reference,
              contractReference: `CTR-${tender.reference}`,
              deliveryReference: nextRecord.deliveryReference,
              escrowReference: escrow?.escrowReference ?? null,
              eventType:
                nextCount > 1 ? 'Corrected Delivery Resubmitted' : 'Delivery Submitted',
              category: 'Delivery' as const,
              actor: actorName,
              timestamp: now,
              outcome: 'Awaiting Buyer Inspection',
              description: `${nextRecord.deliveryReference} submitted by ${nextRecord.supplierName} with ${nextRecord.evidence.length} supporting metadata item(s).`,
              verificationReference: nextRecord.deliveryReference,
              sourceType: 'Application Demo Record' as const,
            },
            ...prev.auditRecords,
          ]
        : prev.auditRecords

    savedRecord = nextRecord

    return {
      ...prev,
      deliveries: nextDeliveries,
      inspections: nextInspections,
      auditRecords: nextAuditRecords,
      activities:
        targetStatus === 'Awaiting Inspection'
          ? [
              {
                id: `act-${Date.now()}-delsub`,
                tenderId: tender.id,
                tenderReference: tender.reference,
                type: 'escrow_updated',
                title:
                  nextCount > 1
                    ? 'Corrected delivery resubmitted'
                    : 'Delivery submitted for inspection',
                description: `${nextRecord.deliveryReference} (${nextRecord.supplierName}) awaits buyer product inspection.`,
                timestamp: now,
                actorLabel: actorName,
              },
              ...prev.activities,
            ]
          : prev.activities,
    }
  })

  if (!savedRecord) {
    throw new Error('Unable to save delivery record.')
  }

  return savedRecord
}

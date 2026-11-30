import type { DeliveryRecord } from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import type {
  DeliveryInspectionRecord,
  InspectionCheckKey,
  InspectionCheckStatus,
  InspectionFindingFlag,
} from '../types/inspection'
import {
  assertValidDeliveryTransition,
  canStartInspection,
} from '../utils/deliveryStateMachine'
import { canTransitionEscrow } from '../utils/escrowStateMachine'
import {
  createDefaultInspectionChecks,
  evaluateInspectionCompletion,
} from '../utils/inspectionValidator'
import { validateTextReason } from '../utils/paymentValidation'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 180): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function getInspectionForDelivery(
  deliveryId: string,
): Promise<DeliveryInspectionRecord | null> {
  await simulateDelay(120)
  const { inspections } = getProcurementStoreState()
  return inspections.find((i) => i.deliveryId === deliveryId) ?? null
}

export async function startInspection(
  deliveryId: string,
  inspectorName: string,
): Promise<{
  delivery: DeliveryRecord
  inspection: DeliveryInspectionRecord
}> {
  await simulateDelay(180)
  const now = new Date().toISOString()
  let resultDelivery: DeliveryRecord | null = null
  let resultInspection: DeliveryInspectionRecord | null = null

  updateProcurementStoreState((prev) => {
    const delivery = prev.deliveries.find((d) => d.id === deliveryId)
    if (!delivery) {
      throw new Error('Delivery record not found.')
    }

    const startCheck = canStartInspection(delivery)
    if (!startCheck.allowed) {
      throw new Error(startCheck.reason)
    }

    const existingInspection = prev.inspections.find(
      (i) => i.deliveryId === deliveryId,
    )

    const nextInspection: DeliveryInspectionRecord = existingInspection ?? {
      id: `insp-${delivery.id}-${Date.now()}`,
      deliveryId: delivery.id,
      deliveryReference: delivery.deliveryReference,
      contractReference: delivery.contractReference,
      tenderId: delivery.tenderId,
      tenderReference: delivery.tenderReference,
      inspectorName,
      status: 'In Progress',
      checks: createDefaultInspectionChecks(delivery),
      flags: [],
      overallSummary: '',
      clarificationNote: null,
      startedAt: now,
      completedAt: null,
      updatedAt: now,
    }

    if (delivery.status !== 'Under Inspection') {
      assertValidDeliveryTransition(delivery.status, 'Under Inspection')
    }

    const nextDelivery: DeliveryRecord = {
      ...delivery,
      status: 'Under Inspection',
      inspectedAt: delivery.inspectedAt ?? now,
      updatedAt: now,
    }

    const nextInspections = existingInspection
      ? prev.inspections
      : [nextInspection, ...prev.inspections]

    resultDelivery = nextDelivery
    resultInspection = nextInspection

    return {
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        d.id === deliveryId ? nextDelivery : d,
      ),
      inspections: nextInspections,
      auditRecords: existingInspection
        ? prev.auditRecords
        : [
            {
              id: `aud-${Date.now()}-inspstart`,
              tenderId: delivery.tenderId,
              tenderReference: delivery.tenderReference,
              contractReference: delivery.contractReference,
              deliveryReference: delivery.deliveryReference,
              escrowReference: null,
              eventType: 'Delivery Inspection Started',
              category: 'Delivery',
              actor: inspectorName,
              timestamp: now,
              outcome: 'Under Inspection',
              description: `Authorized buyer inspector opened verification checklist for ${delivery.deliveryReference}.`,
              verificationReference: delivery.deliveryReference,
              sourceType: 'Application Demo Record',
            },
            ...prev.auditRecords,
          ],
    }
  })

  if (!resultDelivery || !resultInspection) {
    throw new Error('Failed to initialize product inspection.')
  }

  return { delivery: resultDelivery, inspection: resultInspection }
}

export async function updateInspectionResult(params: {
  deliveryId: string
  checkKey: InspectionCheckKey
  status: InspectionCheckStatus
  notes: string
  inspectorName: string
}): Promise<DeliveryInspectionRecord> {
  await simulateDelay(100)
  const { deliveryId, checkKey, status, notes, inspectorName } = params
  const now = new Date().toISOString()
  let updatedInspection: DeliveryInspectionRecord | null = null

  updateProcurementStoreState((prev) => {
    const existing = prev.inspections.find((i) => i.deliveryId === deliveryId)
    const delivery = prev.deliveries.find((d) => d.id === deliveryId)
    if (!existing || !delivery) {
      throw new Error('Inspection checklist has not been started yet.')
    }
    if (delivery.status === 'Accepted' || delivery.status === 'Completed') {
      throw new Error('Accepted deliveries cannot have inspection checks modified.')
    }

    const nextChecks = existing.checks.map((item) =>
      item.key === checkKey ? { ...item, status, notes } : item,
    )

    const nextRecord: DeliveryInspectionRecord = {
      ...existing,
      inspectorName,
      checks: nextChecks,
      updatedAt: now,
    }
    updatedInspection = nextRecord

    return {
      ...prev,
      inspections: prev.inspections.map((i) =>
        i.id === existing.id ? nextRecord : i,
      ),
    }
  })

  if (!updatedInspection) {
    throw new Error('Unable to update inspection check.')
  }
  return updatedInspection
}

export async function updateInspectionFlagsAndSummary(params: {
  deliveryId: string
  flags: InspectionFindingFlag[]
  overallSummary: string
  clarificationNote: string | null
}): Promise<DeliveryInspectionRecord> {
  await simulateDelay(100)
  const { deliveryId, flags, overallSummary, clarificationNote } = params
  const now = new Date().toISOString()
  let updated: DeliveryInspectionRecord | null = null

  updateProcurementStoreState((prev) => {
    const existing = prev.inspections.find((i) => i.deliveryId === deliveryId)
    if (!existing) {
      throw new Error('Inspection record not found.')
    }

    const nextRecord: DeliveryInspectionRecord = {
      ...existing,
      flags,
      overallSummary,
      clarificationNote,
      updatedAt: now,
    }
    updated = nextRecord
    return {
      ...prev,
      inspections: prev.inspections.map((i) =>
        i.id === existing.id ? nextRecord : i,
      ),
    }
  })

  if (!updated) {
    throw new Error('Failed to save inspection findings.')
  }
  return updated
}

export async function completeInspection(
  deliveryId: string,
  inspectorName: string,
): Promise<DeliveryInspectionRecord> {
  await simulateDelay(180)
  const now = new Date().toISOString()
  let completed: DeliveryInspectionRecord | null = null

  updateProcurementStoreState((prev) => {
    const delivery = prev.deliveries.find((d) => d.id === deliveryId)
    const inspection = prev.inspections.find((i) => i.deliveryId === deliveryId)
    if (!delivery || !inspection) {
      throw new Error('Delivery or inspection record not found.')
    }

    const validation = evaluateInspectionCompletion(delivery, inspection)
    if (!validation.allMandatoryInspected) {
      throw new Error(
        'All mandatory inspection checks must be evaluated before completing the inspection.',
      )
    }

    const nextInspection: DeliveryInspectionRecord = {
      ...inspection,
      inspectorName,
      status: validation.canAccept
        ? 'Completed - Passed'
        : 'Completed - Issues Found',
      completedAt: now,
      updatedAt: now,
    }
    completed = nextInspection

    return {
      ...prev,
      inspections: prev.inspections.map((i) =>
        i.id === inspection.id ? nextInspection : i,
      ),
    }
  })

  if (!completed) {
    throw new Error('Unable to complete inspection.')
  }
  return completed
}

export async function acceptDelivery(params: {
  deliveryId: string
  acceptanceSummary: string
  buyerName: string
}): Promise<{
  delivery: DeliveryRecord
  escrow: EscrowRecord | null
}> {
  await simulateDelay(260)
  const { deliveryId, acceptanceSummary, buyerName } = params
  const now = new Date().toISOString()
  let updatedDelivery: DeliveryRecord | null = null
  let updatedEscrow: EscrowRecord | null = null

  updateProcurementStoreState((prev) => {
    const delivery = prev.deliveries.find((d) => d.id === deliveryId)
    if (!delivery) {
      throw new Error('Delivery record not found.')
    }

    const tender = prev.tenders.find((t) => t.id === delivery.tenderId)
    if (!tender || (tender.status !== 'Awarded' && tender.status !== 'Completed')) {
      throw new Error('Cannot accept delivery without an active awarded contract.')
    }

    const inspection = prev.inspections.find((i) => i.deliveryId === deliveryId)
    const validation = evaluateInspectionCompletion(delivery, inspection ?? null)
    if (!validation.canAccept) {
      throw new Error(
        validation.blockingIssues[0] ??
          'All mandatory inspection checks must pass with zero unresolved blocking findings before acceptance.',
      )
    }

    assertValidDeliveryTransition(delivery.status, 'Accepted')

    const linkedEscrow =
      prev.escrows.find((e) => e.tenderId === delivery.tenderId) ?? null

    let nextEscrow: EscrowRecord | null = linkedEscrow
    if (linkedEscrow) {
      const canSetConfirmed = canTransitionEscrow(
        linkedEscrow.status,
        'Delivery Confirmed',
      )
      nextEscrow = {
        ...linkedEscrow,
        status: canSetConfirmed ? 'Delivery Confirmed' : linkedEscrow.status,
        deliveryStatus: 'Confirmed',
        deliveryConfirmedAt: now,
        deliveryConfirmationSource: 'Delivery Module',
        deliveryConfirmationNote:
          acceptanceSummary.trim() ||
          `Delivery ${delivery.deliveryReference} inspected and accepted by ${buyerName}.`,
        updatedAt: now,
      }
    }

    const nextDelivery: DeliveryRecord = {
      ...delivery,
      status: 'Accepted',
      acceptedAt: now,
      acceptedBy: buyerName,
      inspectedAt: delivery.inspectedAt ?? now,
      paymentStatus: nextEscrow?.status ?? delivery.paymentStatus,
      updatedAt: now,
    }

    const nextInspections = inspection
      ? prev.inspections.map((i) =>
          i.id === inspection.id
            ? {
                ...i,
                status: 'Completed - Passed' as const,
                overallSummary:
                  acceptanceSummary.trim() || i.overallSummary || 'Accepted',
                completedAt: i.completedAt ?? now,
                updatedAt: now,
              }
            : i,
        )
      : prev.inspections

    updatedDelivery = nextDelivery
    updatedEscrow = nextEscrow

    return {
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        d.id === deliveryId ? nextDelivery : d,
      ),
      escrows: nextEscrow
        ? prev.escrows.map((e) => (e.id === nextEscrow.id ? nextEscrow : e))
        : prev.escrows,
      inspections: nextInspections,
      auditRecords: [
        {
          id: `aud-${Date.now()}-delacc`,
          tenderId: delivery.tenderId,
          tenderReference: delivery.tenderReference,
          contractReference: delivery.contractReference,
          deliveryReference: delivery.deliveryReference,
          escrowReference: nextEscrow?.escrowReference ?? null,
          eventType: 'Delivery Accepted',
          category: 'Delivery',
          actor: buyerName,
          timestamp: now,
          outcome: nextEscrow?.fundedAt
            ? 'Accepted — Escrow Release Enabled'
            : 'Accepted — Awaiting Escrow Funding',
          description: `Buyer confirmed delivery acceptance for ${delivery.deliveryReference}. Escrow release remains subject to buyer wallet authorization.`,
          verificationReference: delivery.deliveryReference,
          sourceType: 'Application Demo Record',
        },
        ...prev.auditRecords,
      ],
      activities: [
        {
          id: `act-${Date.now()}-delacc`,
          tenderId: delivery.tenderId,
          tenderReference: delivery.tenderReference,
          type: 'escrow_updated',
          title: 'Delivery accepted by buyer',
          description: `${delivery.deliveryReference} passed mandatory inspection checks (${buyerName}). Payment release can now be reviewed in Escrow.`,
          timestamp: now,
          actorLabel: buyerName,
        },
        ...prev.activities,
      ],
    }
  })

  if (!updatedDelivery) {
    throw new Error('Failed to accept delivery.')
  }

  return { delivery: updatedDelivery, escrow: updatedEscrow }
}

export async function rejectDelivery(params: {
  deliveryId: string
  reason: string
  correctiveActionRequest: string
  buyerName: string
  mode?: 'Rejected' | 'Correction Required'
}): Promise<DeliveryRecord> {
  await simulateDelay(240)
  const {
    deliveryId,
    reason,
    correctiveActionRequest,
    buyerName,
    mode = 'Rejected',
  } = params

  const reasonErr = validateTextReason(reason, 10)
  if (reasonErr) {
    throw new Error(reasonErr)
  }

  const now = new Date().toISOString()
  let updatedDelivery: DeliveryRecord | null = null

  updateProcurementStoreState((prev) => {
    const delivery = prev.deliveries.find((d) => d.id === deliveryId)
    if (!delivery) {
      throw new Error('Delivery record not found.')
    }
    if (delivery.status === 'Accepted' || delivery.status === 'Completed') {
      throw new Error('Cannot reject a delivery that has already been accepted.')
    }

    assertValidDeliveryTransition(delivery.status, mode)

    const inspection = prev.inspections.find((i) => i.deliveryId === deliveryId)

    const nextDelivery: DeliveryRecord = {
      ...delivery,
      status: mode,
      rejectedAt: now,
      rejectionReason: reason.trim(),
      correctiveActionRequest: correctiveActionRequest.trim() || null,
      inspectedAt: delivery.inspectedAt ?? now,
      updatedAt: now,
    }

    const nextInspections = inspection
      ? prev.inspections.map((i) =>
          i.id === inspection.id
            ? {
                ...i,
                status: 'Completed - Issues Found' as const,
                overallSummary: reason.trim(),
                completedAt: now,
                updatedAt: now,
              }
            : i,
        )
      : prev.inspections

    updatedDelivery = nextDelivery

    return {
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        d.id === deliveryId ? nextDelivery : d,
      ),
      inspections: nextInspections,
      auditRecords: [
        {
          id: `aud-${Date.now()}-delrej`,
          tenderId: delivery.tenderId,
          tenderReference: delivery.tenderReference,
          contractReference: delivery.contractReference,
          deliveryReference: delivery.deliveryReference,
          escrowReference: null,
          eventType:
            mode === 'Correction Required'
              ? 'Delivery Correction Requested'
              : 'Delivery Rejected',
          category: 'Delivery',
          actor: buyerName,
          timestamp: now,
          outcome: `${mode} — Payment Blocked`,
          description: `${delivery.deliveryReference} marked ${mode}: ${reason.trim()}`,
          verificationReference: delivery.deliveryReference,
          sourceType: 'Application Demo Record',
        },
        ...prev.auditRecords,
      ],
      activities: [
        {
          id: `act-${Date.now()}-delrej`,
          tenderId: delivery.tenderId,
          tenderReference: delivery.tenderReference,
          type: 'escrow_updated',
          title:
            mode === 'Correction Required'
              ? 'Delivery correction requested'
              : 'Delivery rejected during inspection',
          description: `${delivery.deliveryReference} failed inspection (${reason.trim()}). Escrow payout remains blocked.`,
          timestamp: now,
          actorLabel: buyerName,
        },
        ...prev.activities,
      ],
    }
  })

  if (!updatedDelivery) {
    throw new Error('Failed to record delivery rejection.')
  }

  return updatedDelivery
}

export async function requestCorrection(params: {
  deliveryId: string
  reason: string
  correctiveActionRequest: string
  buyerName: string
}): Promise<DeliveryRecord> {
  return rejectDelivery({ ...params, mode: 'Correction Required' })
}

import { createAwaitingPreparationDelivery } from '../data/mockDeliveries'
import { createAwaitingFundingEscrowFromTender } from '../data/mockEscrows'
import type { AwardedContractRecord } from '../types/contract'
import type { EvaluationAuditEvent } from '../types/evaluation'
import type { ProcurementActivityItem } from '../types/procurement'
import { formatLkr } from '../utils/tenderFormatters'
import { getTenderEvaluation } from './evaluationService'
import {
  getProcurementStoreState,
  updateProcurementStoreState,
} from './mockProcurementStore'

function simulateDelay(ms = 220): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export interface AwardTenderInput {
  tenderId: string
  quotationId: string
  buyerName: string
}

export async function awardTenderToRecommendedSupplier({
  tenderId,
  quotationId,
  buyerName,
}: AwardTenderInput): Promise<AwardedContractRecord> {
  await simulateDelay(260)

  const state = getProcurementStoreState()
  const tender = state.tenders.find((t) => t.id === tenderId)
  if (!tender) {
    throw new Error('Tender not found.')
  }
  if (tender.status === 'Awarded' || tender.status === 'Completed') {
    throw new Error(
      'Duplicate award prevented: this tender has already been awarded.',
    )
  }

  const evaluation = await getTenderEvaluation(tenderId, buyerName)
  if (!evaluation.isReadyToAward) {
    throw new Error(
      'All required evaluation readiness checks must pass before awarding a contract.',
    )
  }
  if (evaluation.recommendedQuotationId !== quotationId) {
    throw new Error(
      'Selected quotation does not match the deterministically ranked Rank 1 supplier.',
    )
  }

  const winningQuotation = state.quotations.find((q) => q.id === quotationId)
  if (!winningQuotation) {
    throw new Error('Winning quotation record not found.')
  }

  const now = new Date().toISOString()

  updateProcurementStoreState((prev) => {
    const nextTenders = prev.tenders.map((t) => {
      if (t.id !== tenderId) return t
      return {
        ...t,
        status: 'Awarded' as const,
        updatedAt: now,
        progress: {
          ...t.progress,
          submissionClosed: true,
          evaluationCompleted: true,
          supplierAwarded: true,
        },
      }
    })

    const nextQuotations = prev.quotations.map((q) => {
      if (q.tenderId !== tenderId || q.status === 'Draft' || q.status === 'Withdrawn') {
        return q
      }
      if (q.id === quotationId) {
        return {
          ...q,
          status: 'Awarded' as const,
          updatedAt: now,
          progress: {
            ...q.progress,
            deadlineReached: true,
            aiDocumentAnalysis: true,
            midnightVerification: true,
            tenderEvaluation: true,
            supplierSelection: true,
            contractAward: true,
          },
        }
      }
      const evalRow = evaluation.rows.find((r) => r.quotationId === q.id)
      return {
        ...q,
        status:
          evalRow?.finalStatus === 'Disqualified'
            ? ('Disqualified' as const)
            : ('Not Selected' as const),
        updatedAt: now,
        progress: {
          ...q.progress,
          deadlineReached: true,
          aiDocumentAnalysis: true,
          midnightVerification: true,
          tenderEvaluation: true,
        },
      }
    })

    const activity: ProcurementActivityItem = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenderId,
      tenderReference: tender.reference,
      type: 'tender_awarded',
      title: 'Tender awarded (Demo)',
      description: `${winningQuotation.supplierInfo.organizationName} (${winningQuotation.quotationReference}) selected at ${formatLkr(winningQuotation.pricing.totalAmount)}.`,
      timestamp: now,
      actorLabel: buyerName,
    }

    const auditEvent: EvaluationAuditEvent = {
      id: `eaud-${Date.now()}-award`,
      tenderId,
      eventType: 'Award Confirmed',
      reference: winningQuotation.quotationReference,
      timestamp: now,
      actor: buyerName,
      outcome: `Awarded (${formatLkr(winningQuotation.pricing.totalAmount)})`,
      description: `Application-level demo contract award confirmed for ${winningQuotation.supplierInfo.organizationName}. Proceed to Phase 8 escrow when ready.`,
    }

    const existingEscrow = prev.escrows.find((e) => e.tenderId === tenderId)
    const createdEscrow =
      existingEscrow ??
      createAwaitingFundingEscrowFromTender({
        tender,
        quotationId: winningQuotation.id,
        quotationReference: winningQuotation.quotationReference,
        supplierId: winningQuotation.supplierId,
        supplierName: winningQuotation.supplierInfo.organizationName,
        contractAmountLkr: winningQuotation.pricing.totalAmount,
        awardedAt: now,
      })

    const nextEscrows = existingEscrow
      ? prev.escrows
      : [createdEscrow, ...prev.escrows]

    const existingDelivery = prev.deliveries.find((d) => d.tenderId === tenderId)
    const nextDeliveries = existingDelivery
      ? prev.deliveries
      : [
          createAwaitingPreparationDelivery({
            tender,
            winningQuote: winningQuotation,
            escrow: createdEscrow,
            awardedAt: now,
          }),
          ...prev.deliveries,
        ]

    return {
      ...prev,
      tenders: nextTenders,
      quotations: nextQuotations,
      activities: [activity, ...prev.activities],
      evaluationAudits: [auditEvent, ...prev.evaluationAudits],
      escrows: nextEscrows,
      deliveries: nextDeliveries,
    }
  })

  return {
    id: tender.id,
    contractReference: `CTR-${tender.reference}`,
    tenderId: tender.id,
    tenderReference: tender.reference,
    tenderTitle: tender.title,
    purchasingOrganization: tender.organizationName,
    department: tender.department,
    quotationId: winningQuotation.id,
    quotationReference: winningQuotation.quotationReference,
    supplierId: winningQuotation.supplierId,
    supplierName: winningQuotation.supplierInfo.organizationName,
    contractAmountLkr: winningQuotation.pricing.totalAmount,
    awardedAt: now,
    deliveryLocation: tender.deliveryLocation,
    deliveryDays: winningQuotation.deliveryTerms.deliveryDays,
    expectedDeliveryDate: winningQuotation.deliveryTerms.proposedDeliveryDate,
    warrantyDetails: winningQuotation.deliveryTerms.warrantyDetails,
    paymentTerms: winningQuotation.deliveryTerms.paymentTerms,
    contractStatus: 'Awarded',
    paymentStatus: 'Awaiting Funding',
  }
}

export async function getSupplierContracts(
  supplierId: string,
): Promise<AwardedContractRecord[]> {
  await simulateDelay(160)
  const { tenders, quotations, escrows } = getProcurementStoreState()

  const awardedTenders = tenders.filter(
    (t) => t.status === 'Awarded' || t.status === 'Completed',
  )

  const contracts: AwardedContractRecord[] = []
  for (const tender of awardedTenders) {
    const winningQuote = quotations.find(
      (q) =>
        q.tenderId === tender.id &&
        q.status === 'Awarded' &&
        q.supplierId === supplierId,
    )
    if (!winningQuote) continue
    const linkedEscrow = escrows.find((e) => e.tenderId === tender.id)

    contracts.push({
      id: tender.id,
      contractReference: `CTR-${tender.reference}`,
      tenderId: tender.id,
      tenderReference: tender.reference,
      tenderTitle: tender.title,
      purchasingOrganization: tender.organizationName,
      department: tender.department,
      quotationId: winningQuote.id,
      quotationReference: winningQuote.quotationReference,
      supplierId: winningQuote.supplierId,
      supplierName: winningQuote.supplierInfo.organizationName,
      contractAmountLkr: winningQuote.pricing.totalAmount,
      awardedAt: winningQuote.updatedAt || tender.updatedAt,
      deliveryLocation: tender.deliveryLocation,
      deliveryDays: winningQuote.deliveryTerms.deliveryDays,
      expectedDeliveryDate: winningQuote.deliveryTerms.proposedDeliveryDate,
      warrantyDetails: winningQuote.deliveryTerms.warrantyDetails,
      paymentTerms: winningQuote.deliveryTerms.paymentTerms,
      contractStatus: tender.status === 'Completed' ? 'Completed' : 'Awarded',
      paymentStatus: linkedEscrow?.status ?? 'Awaiting Funding',
    })
  }

  return contracts.sort(
    (a, b) => new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime(),
  )
}

export async function getSupplierContractById(
  contractId: string,
  supplierId: string,
): Promise<{ contract: AwardedContractRecord | null; accessDenied: boolean }> {
  await simulateDelay(140)
  const { tenders, quotations, escrows } = getProcurementStoreState()

  const tender = tenders.find(
    (t) =>
      t.id === contractId &&
      (t.status === 'Awarded' || t.status === 'Completed'),
  )
  if (!tender) {
    return { contract: null, accessDenied: false }
  }

  const winningQuote = quotations.find(
    (q) => q.tenderId === tender.id && q.status === 'Awarded',
  )
  if (!winningQuote) {
    return { contract: null, accessDenied: false }
  }

  if (winningQuote.supplierId !== supplierId) {
    return { contract: null, accessDenied: true }
  }

  const linkedEscrow = escrows.find((e) => e.tenderId === tender.id)

  return {
    accessDenied: false,
    contract: {
      id: tender.id,
      contractReference: `CTR-${tender.reference}`,
      tenderId: tender.id,
      tenderReference: tender.reference,
      tenderTitle: tender.title,
      purchasingOrganization: tender.organizationName,
      department: tender.department,
      quotationId: winningQuote.id,
      quotationReference: winningQuote.quotationReference,
      supplierId: winningQuote.supplierId,
      supplierName: winningQuote.supplierInfo.organizationName,
      contractAmountLkr: winningQuote.pricing.totalAmount,
      awardedAt: winningQuote.updatedAt || tender.updatedAt,
      deliveryLocation: tender.deliveryLocation,
      deliveryDays: winningQuote.deliveryTerms.deliveryDays,
      expectedDeliveryDate: winningQuote.deliveryTerms.proposedDeliveryDate,
      warrantyDetails: winningQuote.deliveryTerms.warrantyDetails,
      paymentTerms: winningQuote.deliveryTerms.paymentTerms,
      contractStatus: tender.status === 'Completed' ? 'Completed' : 'Awarded',
      paymentStatus: linkedEscrow?.status ?? 'Awaiting Funding',
    },
  }
}

import type {
  AuditorProcurementRecordSummary,
  ProcurementAuditDetailData,
  SharedAuditEventRecord,
} from '../types/audit'
import type { EscrowTransactionRecord } from '../types/transaction'
import type { VerificationRequirementRecord } from '../types/verification'
import { formatLkr } from '../utils/tenderFormatters'
import { getTenderEvaluation } from './evaluationService'
import { getProcurementStoreState } from './mockProcurementStore'

function simulateDelay(ms = 140): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export const AUDITOR_DISCLOSURE_POLICY_TEXT =
  'Demo Disclosure Policy: Authorized auditors inspect tender rules, bid counts, verification outcomes, integrity status, awarded contract figures, delivery inspection decisions, and escrow settlements. Confidential pre-deadline prices, losing quotation breakdowns, and private supplier credential attributes remain withheld.'

export function buildUnifiedAuditEvents(): SharedAuditEventRecord[] {
  const {
    activities,
    evaluationAudits,
    verificationHistory,
    transactions,
    auditRecords,
    escrows,
    deliveries,
  } = getProcurementStoreState()

  const events: SharedAuditEventRecord[] = [...auditRecords]
  const seenKeys = new Set(
    events.map((e) => `${e.tenderReference}|${e.eventType}|${e.timestamp}`),
  )

  for (const act of activities) {
    const key = `${act.tenderReference}|${act.title}|${act.timestamp}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    events.push({
      id: `act-${act.id}`,
      tenderId: act.tenderId,
      tenderReference: act.tenderReference,
      contractReference:
        act.type === 'tender_awarded' ? `CTR-${act.tenderReference}` : null,
      deliveryReference:
        deliveries.find((d) => d.tenderId === act.tenderId)?.deliveryReference ??
        null,
      escrowReference:
        escrows.find((e) => e.tenderId === act.tenderId)?.escrowReference ??
        null,
      eventType: act.title,
      category:
        act.type === 'quotation_received'
          ? 'Quotation'
          : act.type === 'tender_awarded'
            ? 'Contract'
            : act.type === 'escrow_updated'
              ? 'Escrow'
              : 'Tender',
      actor: act.actorLabel,
      timestamp: act.timestamp,
      outcome: act.title,
      description: act.description,
      verificationReference: act.tenderReference,
      sourceType: 'Application Demo Record',
    })
  }

  for (const ev of evaluationAudits) {
    const key = `${ev.tenderId}|${ev.eventType}|${ev.timestamp}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    events.push({
      id: `eval-${ev.id}`,
      tenderId: ev.tenderId,
      tenderReference: ev.reference,
      contractReference:
        ev.eventType === 'Award Confirmed' ? `CTR-${ev.reference}` : null,
      deliveryReference: null,
      escrowReference: null,
      eventType: ev.eventType,
      category: 'Evaluation',
      actor: ev.actor,
      timestamp: ev.timestamp,
      outcome: ev.outcome,
      description: ev.description,
      verificationReference: ev.reference,
      sourceType: 'Application Demo Record',
    })
  }

  for (const vh of verificationHistory) {
    const key = `${vh.tenderReference}|${vh.requirementName}|${vh.requestedAt}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    events.push({
      id: `ver-${vh.id}`,
      tenderId: vh.tenderReference,
      tenderReference: vh.tenderReference,
      contractReference: null,
      deliveryReference: null,
      escrowReference: null,
      eventType: `Verification: ${vh.requirementName}`,
      category: 'Verification',
      actor: 'Midnight Demo Adapter',
      timestamp: vh.requestedAt,
      outcome: vh.outcomeStatus,
      description: vh.note,
      verificationReference: vh.requestReference,
      sourceType: 'Simulated Midnight Proof',
    })
  }

  for (const tx of transactions) {
    const key = `${tx.tenderReference}|${tx.category}|${tx.createdAt}`
    if (seenKeys.has(key)) continue
    seenKeys.add(key)
    events.push({
      id: `tx-${tx.id}`,
      tenderId: tx.tenderId,
      tenderReference: tx.tenderReference,
      contractReference: tx.contractReference,
      deliveryReference: null,
      escrowReference: tx.escrowReference,
      eventType: tx.category,
      category: 'Escrow',
      actor: tx.walletProvider ?? 'Demo Wallet',
      timestamp: tx.confirmedAt ?? tx.createdAt,
      outcome: `${tx.status} (${tx.amountTada} tADA)`,
      description: tx.summary,
      verificationReference: tx.onChainTxHash ?? tx.demoReference,
      sourceType: 'Cardano Preprod / Demo Ledger',
    })
  }

  return events.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )
}

export async function getAuditRecords(
  tenderId?: string,
): Promise<SharedAuditEventRecord[]> {
  await simulateDelay(140)
  const all = buildUnifiedAuditEvents()
  if (!tenderId) return all
  const { tenders } = getProcurementStoreState()
  const tender = tenders.find((t) => t.id === tenderId)
  return all.filter(
    (e) =>
      e.tenderId === tenderId ||
      (tender ? e.tenderReference === tender.reference : false),
  )
}

export async function getAuditorProcurementSummaries(): Promise<
  AuditorProcurementRecordSummary[]
> {
  await simulateDelay(150)
  const { tenders, quotations, deliveries, escrows, verificationRequirements } =
    getProcurementStoreState()

  return tenders
    .map((tender) => {
      const submittedCount = quotations.filter(
        (q) =>
          q.tenderId === tender.id &&
          q.status !== 'Draft' &&
          q.status !== 'Withdrawn',
      ).length
      const delivery = deliveries.find((d) => d.tenderId === tender.id)
      const escrow = escrows.find((e) => e.tenderId === tender.id)
      const failedVerifications = verificationRequirements.filter(
        (v) =>
          v.tenderId === tender.id &&
          (v.status === 'Failed' || v.status === 'Expired'),
      ).length

      const isFlagged = Boolean(
        escrow?.dispute.isDisputed ||
          delivery?.status === 'Rejected' ||
          delivery?.status === 'Correction Required' ||
          delivery?.hasPartialQuantityWarning ||
          escrow?.status === 'Failed' ||
          failedVerifications > 0,
      )

      const flagReasons: string[] = []
      if (escrow?.dispute.isDisputed) flagReasons.push('Escrow dispute active')
      if (delivery?.status === 'Rejected') flagReasons.push('Delivery rejected')
      if (delivery?.status === 'Correction Required')
        flagReasons.push('Delivery correction requested')
      if (delivery?.hasPartialQuantityWarning)
        flagReasons.push('Partial delivery quantity reported')
      if (failedVerifications > 0)
        flagReasons.push(`${failedVerifications} failed/expired verification(s)`)

      return {
        tenderId: tender.id,
        tenderReference: tender.reference,
        tenderTitle: tender.title,
        purchasingOrganization: tender.organizationName,
        category: tender.category,
        selectionMethod: tender.evaluationCriteria.primaryMethod,
        tenderStatus: tender.status,
        submittedQuotationCount: submittedCount,
        evaluationStatus: tender.progress.evaluationCompleted
          ? ('Completed' as const)
          : ('Pending' as const),
        awardStatus:
          tender.status === 'Completed'
            ? ('Completed' as const)
            : tender.status === 'Awarded'
              ? ('Awarded' as const)
              : ('Not Awarded' as const),
        deliveryStatus: delivery?.status ?? ('Not Started' as const),
        settlementStatus: escrow?.status ?? ('Not Initialized' as const),
        hasFlaggedIssue: isFlagged,
        flagSummary: flagReasons.length > 0 ? flagReasons.join(' • ') : null,
        createdAt: tender.createdAt,
        updatedAt: tender.updatedAt,
      }
    })
    .sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
}

export async function getProcurementAuditDetails(
  tenderId: string,
): Promise<ProcurementAuditDetailData | null> {
  await simulateDelay(180)
  const state = getProcurementStoreState()
  const tender = state.tenders.find((t) => t.id === tenderId)
  if (!tender) return null

  const summaries = await getAuditorProcurementSummaries()
  const summary = summaries.find((s) => s.tenderId === tenderId)
  if (!summary) return null

  const evaluation = await getTenderEvaluation(tenderId, 'Auditor Oversight')
  const winningQuote = state.quotations.find(
    (q) => q.tenderId === tenderId && q.status === 'Awarded',
  )
  const delivery = state.deliveries.find((d) => d.tenderId === tenderId) ?? null
  const inspection = delivery
    ? state.inspections.find((i) => i.deliveryId === delivery.id) ?? null
    : null
  const escrow = state.escrows.find((e) => e.tenderId === tenderId) ?? null

  const verifications = state.verificationRequirements.filter(
    (v) => v.tenderId === tenderId,
  )
  const verifiedChecksCount = verifications.filter(
    (v) => v.status === 'Verified',
  ).length
  const failedOrPendingChecksCount = verifications.length - verifiedChecksCount

  const analysesCount = state.analysisRecords.filter(
    (a) => a.tenderId === tenderId,
  ).length
  const integrityRecords = state.integrityRecords.filter(
    (i) => i.tenderId === tenderId,
  )
  const mismatchCount = integrityRecords.filter(
    (i) => i.integrityStatus === 'Tampering Detected (Local Mismatch)',
  ).length

  const timeline = (await getAuditRecords(tenderId)).concat(
    evaluation.auditTrail.map((ev) => ({
      id: `ev-${ev.id}`,
      tenderId,
      tenderReference: tender.reference,
      contractReference:
        ev.eventType === 'Award Confirmed' ? `CTR-${tender.reference}` : null,
      deliveryReference: delivery?.deliveryReference ?? null,
      escrowReference: escrow?.escrowReference ?? null,
      eventType: ev.eventType,
      category: 'Evaluation' as const,
      actor: ev.actor,
      timestamp: ev.timestamp,
      outcome: ev.outcome,
      description: ev.description,
      verificationReference: ev.reference,
      sourceType: 'Application Demo Record' as const,
    })),
  )

  // Deduplicate timeline entries
  const uniqueTimeline: SharedAuditEventRecord[] = []
  const seenIds = new Set<string>()
  for (const item of timeline) {
    const key = `${item.eventType}|${item.timestamp}|${item.description}`
    if (seenIds.has(key)) continue
    seenIds.add(key)
    uniqueTimeline.push(item)
  }
  uniqueTimeline.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
  )

  const isAwarded = tender.status === 'Awarded' || tender.status === 'Completed'

  return {
    summary,
    publishedRules: {
      maxBudgetLkr: tender.maxBudget,
      submissionDeadline: tender.submissionDeadline,
      expectedDeliveryDate: tender.expectedDeliveryDate,
      deliveryLocation: tender.deliveryLocation,
      evaluationMethod: tender.evaluationCriteria.primaryMethod,
      minWarrantyYears: tender.eligibilityRequirements.minimumWarrantyYears,
      maxDeliveryDays: tender.eligibilityRequirements.maxDeliveryDays,
      requiredCertifications: [
        ...tender.eligibilityRequirements.requiredCertifications,
      ],
    },
    aiReviewCount: analysesCount,
    verifiedChecksCount,
    failedOrPendingChecksCount,
    integrityStatusLabel:
      integrityRecords.length === 0
        ? 'No local commitment hashes inspected yet'
        : mismatchCount > 0
          ? `${mismatchCount} local hash mismatch(es) detected`
          : `All ${integrityRecords.length} inspected quotation(s) match local hash snapshots`,
    evaluatedCount: evaluation.consideredCount,
    excludedSubmissions: evaluation.excludedSubmissions.map((ex) => ({
      quotationReference: ex.quotationReference,
      submissionReference: ex.submissionReference,
      reason: ex.reason,
    })),
    awardDecision: {
      isAwarded,
      contractReference: isAwarded ? `CTR-${tender.reference}` : null,
      awardedSupplierName:
        isAwarded && winningQuote
          ? winningQuote.supplierInfo.organizationName
          : null,
      awardedAmountLkr:
        isAwarded && winningQuote ? winningQuote.pricing.totalAmount : null,
    },
    deliverySummary: {
      deliveryReference: delivery?.deliveryReference ?? null,
      status: delivery?.status ?? 'Not Started',
      acceptedBy: delivery?.acceptedBy ?? null,
      acceptedAt: delivery?.acceptedAt ?? null,
      rejectionReason: delivery?.rejectionReason ?? null,
      inspectionOutcome: inspection
        ? `${inspection.status}${inspection.overallSummary ? ` — ${inspection.overallSummary}` : ''}`
        : null,
    },
    settlementSummary: {
      escrowReference: escrow?.escrowReference ?? null,
      status: escrow?.status ?? 'Not Initialized',
      settlementAmountTada: escrow?.settlementAmountTada ?? null,
      network: escrow?.network ?? null,
      latestRef:
        escrow?.releaseTxHash ??
        escrow?.fundingTxHash ??
        escrow?.latestDemoRef ??
        null,
    },
    auditTimeline: uniqueTimeline,
    disclosureNotice: `${AUDITOR_DISCLOSURE_POLICY_TEXT} Budget ceiling: ${formatLkr(tender.maxBudget)}.`,
  }
}

export async function getAuditorVerificationRecords(): Promise<
  VerificationRequirementRecord[]
> {
  await simulateDelay(140)
  const { verificationRequirements } = getProcurementStoreState()
  return [...verificationRequirements].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  )
}

export async function getAuditorEscrowTransactions(): Promise<
  EscrowTransactionRecord[]
> {
  await simulateDelay(140)
  const { transactions } = getProcurementStoreState()
  return [...transactions].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  )
}

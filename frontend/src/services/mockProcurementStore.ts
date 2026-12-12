import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../data/mockAnalysisResults'
import { isIntegrationMode } from '../config/featureFlags'
import { createModuleNotConfiguredError } from './api/apiErrors'
import {
  createAwaitingPreparationDelivery,
  INITIAL_MOCK_DELIVERIES,
  INITIAL_MOCK_INSPECTIONS,
} from '../data/mockDeliveries'
import {
  createAwaitingFundingEscrowFromTender,
  INITIAL_MOCK_ESCROWS,
  INITIAL_MOCK_TRANSACTIONS,
} from '../data/mockEscrows'
import {
  INITIAL_MOCK_QUOTATIONS,
  INITIAL_SUPPLIER_PROFILES,
} from '../data/mockQuotations'
import {
  INITIAL_MOCK_TENDERS,
  INITIAL_PROCUREMENT_ACTIVITIES,
} from '../data/mockTenders'
import {
  INITIAL_EVALUATION_AUDIT_EVENTS,
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_HISTORY,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../data/mockVerifications'
import type { DocumentAnalysisRecord } from '../types/analysis'
import type { SharedAuditEventRecord } from '../types/audit'
import type { DeliveryRecord } from '../types/delivery'
import type { EscrowRecord } from '../types/escrow'
import type { EvaluationAuditEvent } from '../types/evaluation'
import type { DeliveryInspectionRecord } from '../types/inspection'
import type { ProcurementActivityItem } from '../types/procurement'
import type { QuotationRecord } from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'
import type { EscrowTransactionRecord } from '../types/transaction'
import type {
  QuotationIntegrityRecord,
  VerificationRequestHistoryItem,
  VerificationRequirementRecord,
} from '../types/verification'

const STORE_STORAGE_KEY = 'fairtender_demo_procurement_store_v6'
const LEGACY_V5_STORAGE_KEY = 'fairtender_demo_procurement_store_v5'
const LEGACY_V4_STORAGE_KEY = 'fairtender_demo_procurement_store_v4'

export interface MockProcurementStoreState {
  tenders: Tender[]
  quotations: QuotationRecord[]
  activities: ProcurementActivityItem[]
  supplierProfiles: Record<string, SupplierProfile>
  analysisRecords: DocumentAnalysisRecord[]
  verificationRequirements: VerificationRequirementRecord[]
  verificationHistory: VerificationRequestHistoryItem[]
  integrityRecords: QuotationIntegrityRecord[]
  evaluationAudits: EvaluationAuditEvent[]
  escrows: EscrowRecord[]
  transactions: EscrowTransactionRecord[]
  deliveries: DeliveryRecord[]
  inspections: DeliveryInspectionRecord[]
  auditRecords: SharedAuditEventRecord[]
}

function createInitialState(): MockProcurementStoreState {
  return {
    tenders: INITIAL_MOCK_TENDERS.map((tender) => ({
      ...tender,
      items: tender.items.map((item) => ({ ...item })),
      eligibilityRequirements: {
        ...tender.eligibilityRequirements,
        requiredCertifications: [
          ...tender.eligibilityRequirements.requiredCertifications,
        ],
        supportingDocuments: [
          ...tender.eligibilityRequirements.supportingDocuments,
        ],
      },
      evaluationCriteria: {
        ...tender.evaluationCriteria,
        futureWeightedScoringPreview: {
          ...tender.evaluationCriteria.futureWeightedScoringPreview,
        },
      },
      progress: { ...tender.progress },
    })),
    quotations: INITIAL_MOCK_QUOTATIONS.map((q) => ({
      ...q,
      supplierInfo: { ...q.supplierInfo },
      items: q.items.map((item) => ({ ...item })),
      pricing: { ...q.pricing },
      deliveryTerms: { ...q.deliveryTerms },
      documents: q.documents.map((doc) => ({ ...doc })),
      eligibilityDeclarations: { ...q.eligibilityDeclarations },
      progress: { ...q.progress },
    })),
    activities: INITIAL_PROCUREMENT_ACTIVITIES.map((a) => ({ ...a })),
    supplierProfiles: Object.fromEntries(
      Object.entries(INITIAL_SUPPLIER_PROFILES).map(([id, profile]) => [
        id,
        {
          ...profile,
          productCategories: [...profile.productCategories],
          credentials: profile.credentials.map((cred) => ({ ...cred })),
        },
      ]),
    ),
    analysisRecords: INITIAL_MOCK_ANALYSIS_RESULTS.map((record) => ({
      ...record,
      processingStages: { ...record.processingStages },
      extractedFields: record.extractedFields.map((f) => ({ ...f })),
      requirementMatches: record.requirementMatches.map((m) => ({ ...m })),
      findings: record.findings.map((f) => ({ ...f })),
    })),
    verificationRequirements: INITIAL_VERIFICATION_REQUIREMENTS.map((r) => ({
      ...r,
    })),
    verificationHistory: INITIAL_VERIFICATION_HISTORY.map((h) => ({ ...h })),
    integrityRecords: INITIAL_INTEGRITY_RECORDS.map((i) => ({
      ...i,
      originalSnapshot: { ...i.originalSnapshot },
      demoModifiedSnapshot: i.demoModifiedSnapshot
        ? { ...i.demoModifiedSnapshot }
        : null,
    })),
    evaluationAudits: INITIAL_EVALUATION_AUDIT_EVENTS.map((e) => ({ ...e })),
    escrows: INITIAL_MOCK_ESCROWS.map((e) => ({
      ...e,
      refundEligibility: { ...e.refundEligibility },
      dispute: { ...e.dispute },
    })),
    transactions: INITIAL_MOCK_TRANSACTIONS.map((tx) => ({ ...tx })),
    deliveries: INITIAL_MOCK_DELIVERIES.map((d) => ({
      ...d,
      items: d.items.map((item) => ({ ...item })),
      evidence: d.evidence.map((ev) => ({ ...ev })),
    })),
    inspections: INITIAL_MOCK_INSPECTIONS.map((insp) => ({
      ...insp,
      checks: insp.checks.map((c) => ({ ...c })),
      flags: [...insp.flags],
    })),
    auditRecords: [],
  }
}

function synchronizeAwardedEscrowsAndDeliveries(
  state: MockProcurementStoreState,
): MockProcurementStoreState {
  const existingEscrowTenderIds = new Set(state.escrows.map((e) => e.tenderId))
  const existingDeliveryTenderIds = new Set(
    state.deliveries.map((d) => d.tenderId),
  )

  const missingEscrows: EscrowRecord[] = []
  const missingDeliveries: DeliveryRecord[] = []

  for (const tender of state.tenders) {
    if (tender.status !== 'Awarded' && tender.status !== 'Completed') continue
    const winningQuote = state.quotations.find(
      (q) => q.tenderId === tender.id && q.status === 'Awarded',
    )
    if (!winningQuote) continue

    let linkedEscrow =
      state.escrows.find((e) => e.tenderId === tender.id) ?? null

    if (!existingEscrowTenderIds.has(tender.id)) {
      linkedEscrow = createAwaitingFundingEscrowFromTender({
        tender,
        quotationId: winningQuote.id,
        quotationReference: winningQuote.quotationReference,
        supplierId: winningQuote.supplierId,
        supplierName: winningQuote.supplierInfo.organizationName,
        contractAmountLkr: winningQuote.pricing.totalAmount,
        awardedAt: winningQuote.updatedAt || tender.updatedAt,
      })
      missingEscrows.push(linkedEscrow)
    }

    if (!existingDeliveryTenderIds.has(tender.id)) {
      missingDeliveries.push(
        createAwaitingPreparationDelivery({
          tender,
          winningQuote,
          escrow: linkedEscrow,
          awardedAt: winningQuote.updatedAt || tender.updatedAt,
        }),
      )
    }
  }

  const legacyDemoAmounts = new Set([50, 75, 100])
  const nextEscrows = (
    missingEscrows.length > 0
      ? [...missingEscrows, ...state.escrows]
      : state.escrows
  ).map((escrow) =>
    escrow.isDemoRecord && legacyDemoAmounts.has(escrow.settlementAmountTada)
      ? { ...escrow, settlementAmountTada: 5 }
      : escrow,
  )

  const nextTransactions = state.transactions.map((tx) =>
    tx.isDemoTransaction && legacyDemoAmounts.has(tx.amountTada)
      ? { ...tx, amountTada: 5 }
      : tx,
  )

  const syncedDeliveries = (
    missingDeliveries.length > 0
      ? [...missingDeliveries, ...state.deliveries]
      : state.deliveries
  ).map((del) => {
    const escrow = nextEscrows.find((e) => e.tenderId === del.tenderId)
    if (!escrow) return del
    const nextPaymentStatus = escrow.status
    const nextEscrowId = escrow.id
    if (
      del.paymentStatus === nextPaymentStatus &&
      del.escrowId === nextEscrowId
    ) {
      return del
    }
    return {
      ...del,
      escrowId: nextEscrowId,
      paymentStatus: nextPaymentStatus,
    }
  })

  if (
    missingEscrows.length === 0 &&
    missingDeliveries.length === 0 &&
    syncedDeliveries.every((d, idx) => d === state.deliveries[idx])
  ) {
    return state
  }

  return {
    ...state,
    escrows: nextEscrows,
    transactions: nextTransactions,
    deliveries: syncedDeliveries,
  }
}

function loadStoreState(): MockProcurementStoreState {
  try {
    const rawV6 = window.localStorage.getItem(STORE_STORAGE_KEY)
    const raw =
      rawV6 ??
      window.localStorage.getItem(LEGACY_V5_STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_V4_STORAGE_KEY)
    if (!raw) {
      return synchronizeAwardedEscrowsAndDeliveries(createInitialState())
    }
    const parsed = JSON.parse(raw) as Partial<MockProcurementStoreState>
    if (
      Array.isArray(parsed.tenders) &&
      Array.isArray(parsed.quotations) &&
      Array.isArray(parsed.activities) &&
      Array.isArray(parsed.analysisRecords) &&
      Array.isArray(parsed.verificationRequirements) &&
      Array.isArray(parsed.verificationHistory) &&
      Array.isArray(parsed.integrityRecords) &&
      Array.isArray(parsed.evaluationAudits) &&
      parsed.supplierProfiles &&
      typeof parsed.supplierProfiles === 'object'
    ) {
      const defaults = createInitialState()
      const hydrated: MockProcurementStoreState = {
        tenders: parsed.tenders,
        quotations: parsed.quotations,
        activities: parsed.activities,
        supplierProfiles: parsed.supplierProfiles,
        analysisRecords: parsed.analysisRecords,
        verificationRequirements: parsed.verificationRequirements,
        verificationHistory: parsed.verificationHistory,
        integrityRecords: parsed.integrityRecords,
        evaluationAudits: parsed.evaluationAudits,
        escrows: Array.isArray(parsed.escrows) ? parsed.escrows : defaults.escrows,
        transactions: Array.isArray(parsed.transactions)
          ? parsed.transactions
          : defaults.transactions,
        deliveries: Array.isArray(parsed.deliveries)
          ? parsed.deliveries
          : defaults.deliveries,
        inspections: Array.isArray(parsed.inspections)
          ? parsed.inspections
          : defaults.inspections,
        auditRecords: Array.isArray(parsed.auditRecords)
          ? parsed.auditRecords
          : defaults.auditRecords,
      }
      const synced = synchronizeAwardedEscrowsAndDeliveries(hydrated)
      if (!rawV6) {
        persistStoreState(synced)
      }
      return synced
    }
    return synchronizeAwardedEscrowsAndDeliveries(createInitialState())
  } catch {
    return synchronizeAwardedEscrowsAndDeliveries(createInitialState())
  }
}

let storeState: MockProcurementStoreState | null = isIntegrationMode()
  ? null
  : loadStoreState()

function persistStoreState(state: MockProcurementStoreState): void {
  try {
    window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage write errors in restricted environments
  }
}

export function getProcurementStoreState(): MockProcurementStoreState {
  if (isIntegrationMode()) {
    throw createModuleNotConfiguredError(
      'backend',
      'Synthetic demo store access is blocked while VITE_APP_MODE=integration. Connect confirmed backend API endpoints.',
    )
  }
  if (!storeState) {
    storeState = loadStoreState()
  }
  return storeState
}

export function updateProcurementStoreState(
  updater: (prev: MockProcurementStoreState) => MockProcurementStoreState,
): MockProcurementStoreState {
  const current = getProcurementStoreState()
  storeState = updater(current)
  persistStoreState(storeState)
  return storeState
}

export function resetProcurementStoreState(): MockProcurementStoreState {
  if (isIntegrationMode()) {
    throw createModuleNotConfiguredError('backend')
  }
  storeState = createInitialState()
  persistStoreState(storeState)
  return storeState
}

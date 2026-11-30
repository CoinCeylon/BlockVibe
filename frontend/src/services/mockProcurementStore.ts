import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../data/mockAnalysisResults'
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
import type { EscrowRecord } from '../types/escrow'
import type { EvaluationAuditEvent } from '../types/evaluation'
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

const STORE_STORAGE_KEY = 'fairtender_demo_procurement_store_v5'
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
  }
}

function synchronizeAwardedEscrows(
  state: MockProcurementStoreState,
): MockProcurementStoreState {
  const existingTenderIds = new Set(state.escrows.map((e) => e.tenderId))
  const missingEscrows: EscrowRecord[] = []

  for (const tender of state.tenders) {
    if (
      (tender.status === 'Awarded' || tender.status === 'Completed') &&
      !existingTenderIds.has(tender.id)
    ) {
      const winningQuote = state.quotations.find(
        (q) => q.tenderId === tender.id && q.status === 'Awarded',
      )
      if (!winningQuote) continue
      missingEscrows.push(
        createAwaitingFundingEscrowFromTender({
          tender,
          quotationId: winningQuote.id,
          quotationReference: winningQuote.quotationReference,
          supplierId: winningQuote.supplierId,
          supplierName: winningQuote.supplierInfo.organizationName,
          contractAmountLkr: winningQuote.pricing.totalAmount,
          awardedAt: winningQuote.updatedAt || tender.updatedAt,
        }),
      )
    }
  }

  if (missingEscrows.length === 0) {
    return state
  }

  return {
    ...state,
    escrows: [...missingEscrows, ...state.escrows],
  }
}

function loadStoreState(): MockProcurementStoreState {
  try {
    const rawV5 = window.localStorage.getItem(STORE_STORAGE_KEY)
    const raw = rawV5 ?? window.localStorage.getItem(LEGACY_V4_STORAGE_KEY)
    if (!raw) {
      return synchronizeAwardedEscrows(createInitialState())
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
      }
      const synced = synchronizeAwardedEscrows(hydrated)
      if (!rawV5) {
        persistStoreState(synced)
      }
      return synced
    }
    return synchronizeAwardedEscrows(createInitialState())
  } catch {
    return synchronizeAwardedEscrows(createInitialState())
  }
}

let storeState: MockProcurementStoreState = loadStoreState()

function persistStoreState(state: MockProcurementStoreState): void {
  try {
    window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage write errors in restricted environments
  }
}

export function getProcurementStoreState(): MockProcurementStoreState {
  return storeState
}

export function updateProcurementStoreState(
  updater: (prev: MockProcurementStoreState) => MockProcurementStoreState,
): MockProcurementStoreState {
  storeState = updater(storeState)
  persistStoreState(storeState)
  return storeState
}

export function resetProcurementStoreState(): MockProcurementStoreState {
  storeState = createInitialState()
  persistStoreState(storeState)
  return storeState
}

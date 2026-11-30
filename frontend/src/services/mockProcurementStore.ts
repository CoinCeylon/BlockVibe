import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../data/mockAnalysisResults'
import {
  INITIAL_MOCK_QUOTATIONS,
  INITIAL_SUPPLIER_PROFILES,
} from '../data/mockQuotations'
import {
  INITIAL_MOCK_TENDERS,
  INITIAL_PROCUREMENT_ACTIVITIES,
} from '../data/mockTenders'
import type { DocumentAnalysisRecord } from '../types/analysis'
import type { ProcurementActivityItem } from '../types/procurement'
import type { QuotationRecord } from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'

const STORE_STORAGE_KEY = 'fairtender_demo_procurement_store_v3'

export interface MockProcurementStoreState {
  tenders: Tender[]
  quotations: QuotationRecord[]
  activities: ProcurementActivityItem[]
  supplierProfiles: Record<string, SupplierProfile>
  analysisRecords: DocumentAnalysisRecord[]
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
  }
}

function loadStoreState(): MockProcurementStoreState {
  try {
    const raw = window.localStorage.getItem(STORE_STORAGE_KEY)
    if (!raw) {
      return createInitialState()
    }
    const parsed = JSON.parse(raw) as Partial<MockProcurementStoreState>
    if (
      Array.isArray(parsed.tenders) &&
      Array.isArray(parsed.quotations) &&
      Array.isArray(parsed.activities) &&
      Array.isArray(parsed.analysisRecords) &&
      parsed.supplierProfiles &&
      typeof parsed.supplierProfiles === 'object'
    ) {
      return parsed as MockProcurementStoreState
    }
    return createInitialState()
  } catch {
    return createInitialState()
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

import type { DeliveryStatus } from './delivery'
import type { EscrowStatus } from './escrow'
import type { ProcurementCategory, TenderStatus } from './procurement'

export type AuditRecordSourceType =
  | 'Application Demo Record'
  | 'Local Hash Check'
  | 'Simulated Midnight Proof'
  | 'Cardano Preprod / Demo Ledger'

export interface SharedAuditEventRecord {
  id: string
  tenderId: string
  tenderReference: string
  contractReference: string | null
  deliveryReference: string | null
  escrowReference: string | null
  eventType: string
  category:
    | 'Tender'
    | 'Quotation'
    | 'Verification'
    | 'Evaluation'
    | 'Contract'
    | 'Delivery'
    | 'Escrow'
  actor: string
  timestamp: string
  outcome: string
  description: string
  verificationReference: string | null
  sourceType: AuditRecordSourceType
}

export interface AuditorProcurementRecordSummary {
  tenderId: string
  tenderReference: string
  tenderTitle: string
  purchasingOrganization: string
  category: ProcurementCategory
  selectionMethod: string
  tenderStatus: TenderStatus
  submittedQuotationCount: number | null
  evaluationStatus: 'Pending' | 'Completed'
  awardStatus: 'Not Awarded' | 'Awarded' | 'Completed'
  deliveryStatus: DeliveryStatus | 'Not Started'
  settlementStatus: EscrowStatus | 'Not Initialized'
  hasFlaggedIssue: boolean
  flagSummary: string | null
  createdAt: string
  updatedAt: string
}

export interface ProcurementAuditDetailData {
  summary: AuditorProcurementRecordSummary
  publishedRules: {
    maxBudgetLkr: number
    submissionDeadline: string
    expectedDeliveryDate: string
    deliveryLocation: string
    evaluationMethod: string
    minWarrantyYears: number
    maxDeliveryDays: number
    requiredCertifications: string[]
  }
  aiReviewCount: number
  verifiedChecksCount: number
  failedOrPendingChecksCount: number
  integrityStatusLabel: string
  evaluatedCount: number
  excludedSubmissions: Array<{
    quotationReference: string
    submissionReference: string
    reason: string
  }>
  awardDecision: {
    isAwarded: boolean
    contractReference: string | null
    /** Disclosed to auditor ONLY when contract has actually been awarded; otherwise withheld. */
    awardedSupplierName: string | null
    awardedAmountLkr: number | null
  }
  deliverySummary: {
    deliveryReference: string | null
    status: DeliveryStatus | 'Not Started'
    acceptedBy: string | null
    acceptedAt: string | null
    rejectionReason: string | null
    inspectionOutcome: string | null
  }
  settlementSummary: {
    escrowReference: string | null
    status: EscrowStatus | 'Not Initialized'
    settlementAmountTada: number | null
    network: string | null
    latestRef: string | null
  }
  auditTimeline: SharedAuditEventRecord[]
  disclosureNotice: string
}

export interface AuditFilterState {
  search: string
  category: string
  organization: string
  status: string
  dateFrom: string
  dateTo: string
  sortBy: 'updated_desc' | 'updated_asc' | 'reference_asc'
}

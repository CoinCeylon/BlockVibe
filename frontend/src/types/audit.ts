import type {
  BackendAnchorStatus,
  BackendAnchorType,
  BackendAuditOutcome,
} from './auditApi'
import type { DeliveryStatus } from './delivery'
import type { EscrowStatus } from './escrow'
import type { ProcurementCategory, TenderStatus } from './procurement'

export type { BackendAnchorStatus, BackendAnchorType, BackendAuditOutcome }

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

export interface AuditorAnchorSummary {
  anchorId: string | null
  anchorType: BackendAnchorType | string
  commitment: string | null
  status: BackendAnchorStatus
  txHash: string | null
  confirmations: number | null
  network: string
  explorerUrl: string | null
  createdAt: string | null
  confirmedAt: string | null
}

export interface AuditorTenderRecordsSummary {
  tenderId: string
  reference: string
  tenderStatus: string
  ruleCommitment: string | null
  frozenBidSet: string | null
  acceptedBidCount: number | null
  anchors: AuditorAnchorSummary[]
  evaluation: {
    evaluationId: string | null
    status: string
    evaluationMethod: string | null
    algorithmVersion: string | null
    winnerQuotationId: string | null
    winnerSupplierOrganizationId: string | null
    evaluatedAt: string | null
  } | null
  verification: {
    verificationId: string | null
    status: string
    verificationSource: string | null
    isDemoAuthorized: boolean
    proofRef: string | null
    selectionStatus: string | null
    circuitVersion: string | null
    network: string | null
    midnightTxId: string | null
    generatedAt: string | null
    verifiedAt: string | null
    errorCode: string | null
  } | null
  contract: {
    contractId: string
    reference: string
    status: string
    contractValueMinor: number | null
    contractValueLkr: number | null
    currency: string
    authorizationMode: string | null
    isDemoAuthorized: boolean
    awardedAt: string | null
    deliveryDueAt: string | null
  } | null
  escrow: {
    escrowId: string | null
    status: string
    operationState: string | null
    amountLovelace: number | null
    amountAdaDisplay: string
    network: string
    lockTxId: string | null
    releaseTxId: string | null
    refundTxId: string | null
    confirmations: number | null
    explorerUrl: string | null
    updatedAt: string | null
  } | null
  isEndpointEnabled: boolean
  isSimulated: boolean
}

export interface AuditorEventSummary {
  eventId: string
  tenderId: string
  eventType: string
  category: string
  outcome: BackendAuditOutcome
  actor: string | null
  timestamp: string
  description: string
  reference: string | null
  txHash: string | null
  explorerUrl: string | null
}

export interface AuditorTenderEventsPage {
  items: AuditorEventSummary[]
  limit: number
  offset: number
  hasNextPage: boolean
  hasPrevPage: boolean
}

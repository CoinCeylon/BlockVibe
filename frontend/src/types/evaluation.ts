import type { EvaluationMethod } from './procurement'

export type ComplianceCheckOutcome =
  | 'Passed'
  | 'Failed'
  | 'Pending'
  | 'Not Applicable'

export type SupplierEvaluationStatus =
  | 'Qualified'
  | 'Disqualified'
  | 'Pending Review'
  | 'Excluded'

export interface EvaluationReadinessChecklist {
  submissionClosed: boolean
  documentsReviewed: boolean
  commercialConditionsEvaluated: boolean
  eligibilityVerificationsCompleted: boolean
  integrityChecksCompleted: boolean
  allValidSubmissionsIncluded: boolean
}

export interface CriterionEvaluationDetail {
  criterion: string
  required: string
  offered: string
  outcome: ComplianceCheckOutcome
  note: string
}

export interface SupplierEvaluationRow {
  quotationId: string
  submissionReference: string
  quotationReference: string
  supplierId: string
  supplierName: string
  quotedAmountLkr: number
  quantityCompliance: ComplianceCheckOutcome
  warrantyCompliance: ComplianceCheckOutcome
  deliveryCompliance: ComplianceCheckOutcome
  technicalCompliance: ComplianceCheckOutcome
  eligibilityVerificationStatus: ComplianceCheckOutcome
  quotationIntegrityStatus: ComplianceCheckOutcome
  finalStatus: SupplierEvaluationStatus
  rank?: number
  submissionSequence?: number | null
  tieBreakApplied?: boolean
  reasons: string[]
  detailsBreakdown: CriterionEvaluationDetail[]
}

export interface ExcludedSubmissionSummary {
  quotationId: string
  quotationReference: string
  submissionReference: string
  reason: string
}

export interface EvaluationAuditEvent {
  id: string
  tenderId: string
  eventType:
    | 'Evaluation Started'
    | 'Requirements Checked'
    | 'Verification Results Received'
    | 'Quotation Integrity Checked'
    | 'Evaluation Completed'
    | 'Recommended Supplier Identified'
    | 'Award Confirmed'
  reference: string
  timestamp: string
  actor: string
  outcome: string
  description: string
}

export interface TenderEvaluationResult {
  tenderId: string
  tenderReference: string
  tenderTitle: string
  evaluationMethod: EvaluationMethod
  algorithmVersion?: string
  ruleCommitmentLabel: string
  isSimulated?: boolean
  midnightVerificationStatus?:
    | 'Not Verified (Pending Midnight)'
    | 'Demo Simulated Checks Only'
  isPreDeadlineLocked: boolean
  readiness: EvaluationReadinessChecklist
  isReadyToAward: boolean
  noEligibleBids?: boolean
  tieResolutionNote?: string | null
  totalSubmissionsCount: number
  consideredCount: number
  excludedSubmissions: ExcludedSubmissionSummary[]
  rows: SupplierEvaluationRow[]
  hasTieRequiringResolution: boolean
  recommendedQuotationId?: string
  recommendedSupplierName?: string
  recommendedAmountLkr?: number
  evaluatedAt: string
  reviewerIdentity: string
  isAwarded: boolean
  auditTrail: EvaluationAuditEvent[]
}

import type {
  DocumentAnalysisStatus,
  RequirementMatchResult,
} from './analysis'
import type { Tender } from './tender'

export type PreliminaryEligibilityStatus =
  | 'Passes Listed Numerical Rules (Pending Midnight ZK)'
  | 'Fails Listed Requirement(s)'
  | 'Incomplete / Manual Review'

export interface ComparisonRow {
  quotationId: string
  submissionReference: string
  quotationReference: string
  supplierName: string
  totalPriceLkr: number
  warrantyYears: number
  deliveryDays: number
  quantityOffered: number
  requirementMatches: RequirementMatchResult[]
  passesNumericalRequirements: boolean
  failedRequirementsCount: number
  missingOrManualCount: number
  supportingDocumentsCount: number
  supportingDocumentsStatus: string
  analysisStatus: DocumentAnalysisStatus
  preliminaryEligibilityStatus: PreliminaryEligibilityStatus
  isLowestOverallPrice: boolean
  isLowestQualifiedPreliminaryPrice: boolean
}

export interface TenderComparisonResult {
  tender: Tender
  isPreDeadlineLocked: boolean
  rows: ComparisonRow[]
  lowestOverallQuotationId?: string
  lowestQualifiedPreliminaryQuotationId?: string
}

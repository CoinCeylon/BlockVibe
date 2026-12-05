export const ANALYSIS_STATUSES = [
  'Not Analyzed',
  'Queued',
  'Processing',
  'Review Required',
  'Review Completed',
  'Failed',
] as const

export type DocumentAnalysisStatus = (typeof ANALYSIS_STATUSES)[number]

export type FieldReviewStatus = 'Unreviewed' | 'Confirmed' | 'Corrected'

export type ExtractedFieldDataType =
  | 'string'
  | 'number'
  | 'currency_lkr'
  | 'duration_days'
  | 'duration_years'
  | 'date'
  | 'string_list'

export type ExtractedFieldKey =
  | 'supplierOrganizationName'
  | 'quotationReference'
  | 'productName'
  | 'brandAndModel'
  | 'quantity'
  | 'unitPrice'
  | 'totalPrice'
  | 'warrantyPeriod'
  | 'deliveryDuration'
  | 'paymentTerms'
  | 'quotationValidityDate'
  | 'requiredCertifications'
  | 'businessRegistration'

export interface ExtractedFieldRecord {
  key: ExtractedFieldKey
  label: string
  expectedDataType: ExtractedFieldDataType
  originalExtractedValue: string | number | null
  reviewedValue: string | number | null
  sourceDocumentReference?: string
  confidenceScore?: number
  reviewStatus: FieldReviewStatus
  reviewNote?: string
}

export interface AnalysisProcessingStages {
  documentSelected: boolean
  documentProcessing: boolean
  textExtraction: boolean
  structuredInfoExtraction: boolean
  requirementComparison: boolean
  humanReviewRequired: boolean
  reviewCompleted: boolean
}

export type RequirementMatchStatus =
  | 'Meets Requirement'
  | 'Does Not Meet Requirement'
  | 'Missing Information'
  | 'Manual Review Required'

export interface RequirementMatchResult {
  id: string
  requirementName: string
  requiredValue: string
  offeredValue: string
  status: RequirementMatchStatus
  evidenceAvailable: boolean
  evidenceReference?: string
  reviewNotes: string
}

export type FindingSeverity = 'Critical' | 'Warning' | 'Information'
export type FindingResolutionStatus = 'Open' | 'Acknowledged' | 'Resolved'

export interface DocumentFinding {
  id: string
  title: string
  description: string
  severity: FindingSeverity
  affectedField: string
  evidenceReference?: string
  recommendedAction: string
  resolutionStatus: FindingResolutionStatus
  resolutionNote?: string
}

export interface DocumentAnalysisRecord {
  id: string
  quotationId: string
  quotationReference: string
  submissionReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  documentName: string
  documentType: string
  fileSizeBytes?: number
  pageCount?: number
  hasOriginalLocalFile: boolean
  isSimulatedDemo: boolean
  status: DocumentAnalysisStatus
  errorMessage?: string
  processingStages: AnalysisProcessingStages
  extractedFields: ExtractedFieldRecord[]
  requirementMatches: RequirementMatchResult[]
  findings: DocumentFinding[]
  reviewerNotes: string
  reviewCompletedAt?: string
  reviewedBy?: string
  updatedAt: string
}

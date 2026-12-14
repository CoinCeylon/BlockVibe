export const QUOTATION_STATUSES = [
  'Draft',
  'Accepted',
  'Cancelled',
  'Submitted',
  'Sealed',
  'Under Review',
  'Awaiting Review',
  'Verification Pending',
  'Qualified',
  'Disqualified',
  'Awarded',
  'Not Selected',
  'Withdrawn',
] as const

export type QuotationSubmissionStatus = (typeof QUOTATION_STATUSES)[number]

export type QuotationDocumentStatus =
  | 'Draft Incomplete'
  | 'Sealed Pre-Deadline'
  | 'Package Uploaded'
  | 'Pending Completeness Check'

export type QuotationVerificationStatus =
  | 'Not Submitted'
  | 'Pending Midnight Proof'
  | 'Eligibility Rules Defined'
  | 'Withdrawn'

export type QuotationDocumentCategory =
  | 'Quotation PDF'
  | 'Business Registration Certificate'
  | 'Product Specification Document'
  | 'Warranty Document'
  | 'Certification Document'

export interface QuotationDocumentMetadata {
  id: string
  category: QuotationDocumentCategory
  fileName: string
  fileSizeBytes: number
  fileType: string
  selectedInSessionOnly: boolean
  statusLabel: string
}

export interface QuotationSupplierInfo {
  organizationName: string
  registrationNumber: string
  contactPerson: string
  contactEmail: string
  contactPhone: string
  businessAddress: string
}

export interface QuotationLineItem {
  tenderItemId: string
  requestedItemName: string
  offeredProduct: string
  brand: string
  model: string
  description: string
  quantity: number
  unit: string
  unitPrice: number
  warrantyPeriod: string
  technicalSpecifications: string
  additionalNotes: string
}

export interface QuotationPricingSummary {
  subtotal: number
  taxRatePercent: number
  taxAmount: number
  discountAmount: number
  totalAmount: number
  currency: 'LKR'
}

export interface QuotationDeliveryTerms {
  deliveryDays: number
  proposedDeliveryDate: string
  deliveryMethod: string
  warrantyDetails: string
  paymentTerms: string
  validityDays: number
  additionalConditions: string
}

export type EligibilityDeclarationStatus =
  | 'Information provided'
  | 'Pending document review'
  | 'Verification required'

export interface SupplierEligibilityDeclaration {
  businessRegistrationNumber: string
  yearsExperience: number
  certificationsDeclared: string
  offeredWarrantyYears: number
  deliveryCapabilityDays: number
  financialEligibilityDeclaration: string
  declarationStatus: EligibilityDeclarationStatus
  notes: string
}

export interface QuotationProgressStages {
  draftCreated: boolean
  quotationSubmitted: boolean
  deadlineReached: boolean
  aiDocumentAnalysis: boolean
  midnightVerification: boolean
  tenderEvaluation: boolean
  supplierSelection: boolean
  contractAward: boolean
  paymentSettlement: boolean
}

export interface QuotationFormValues {
  supplierInfo: QuotationSupplierInfo
  items: QuotationLineItem[]
  taxRatePercent: string
  discountAmount: string
  deliveryTerms: QuotationDeliveryTerms
  documents: QuotationDocumentMetadata[]
  eligibilityDeclarations: SupplierEligibilityDeclaration
}

export interface AuthorizedPostDeadlineSummary {
  authorizedDemoSupplierAlias: string
  indicativeTotalLkr: number
  proposedDeliveryDays: number
  proposedWarrantyYears: number
  summaryNote: string
  complianceChecklist: string[]
}

export interface MappedBackendQuotationItem {
  id: string
  tenderItemId: string | null
  position: number
  description: string | null
  quantity: number | null
  unitPriceMinor: number | null
  lineTotalMinor: number | null
  specifications: Record<string, unknown>
  brand: string | null
  model: string | null
  warrantyMonths: number | null
}

export interface NullableQuotationPricingMinor {
  subtotalMinor: number | null
  taxMinor: number | null
  discountMinor: number | null
  totalPriceMinor: number | null
}

export interface QuotationRecord {
  id: string
  quotationReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  purchasingOrganization: string
  supplierId: string
  supplierOrganizationId?: string
  submissionReference: string
  anonymousLabel: string
  createdAt: string
  updatedAt: string
  submittedAt: string
  tenderDeadline: string
  documentStatus: QuotationDocumentStatus
  status: QuotationSubmissionStatus
  backendStatus?: 'draft' | 'accepted' | 'cancelled'
  verificationStatus: QuotationVerificationStatus
  isSealedPreDeadline: boolean
  isIntegrationRecord?: boolean
  isSummaryOnly?: boolean
  schemaVersion?: string
  quotationDate?: string | null
  validUntil?: string | null
  submissionSequence?: number | null
  confirmedBy?: string | null
  nullablePricing?: NullableQuotationPricingMinor
  nullableDeliveryDays?: number | null
  nullablePaymentTerms?: string | null
  backendItems?: MappedBackendQuotationItem[]
  tenderTitleKnown?: boolean
  tenderDeadlineKnown?: boolean
  rawUpdatedAt?: string
  supplierInfo: QuotationSupplierInfo
  items: QuotationLineItem[]
  pricing: QuotationPricingSummary
  deliveryTerms: QuotationDeliveryTerms
  documents: QuotationDocumentMetadata[]
  eligibilityDeclarations: SupplierEligibilityDeclaration
  progress: QuotationProgressStages
  authorizedPostDeadlineSummary?: AuthorizedPostDeadlineSummary
}

export interface IntegrationQuotationSpecEntry {
  key: string
  value: string
}

export interface IntegrationQuotationEditItem {
  existingServerItemId: string | null
  tenderItemId: string | null
  description: string
  quantity: string
  unitPriceRupees: string
  lineTotalRupees: string
  brand: string
  model: string
  warrantyMonths: string
  specifications: IntegrationQuotationSpecEntry[]
}

export interface IntegrationQuotationEditDraft {
  expectedUpdatedAt: string
  supplierName: string
  quotationReference: string
  quotationDate: string
  subtotalRupees: string
  taxRupees: string
  discountRupees: string
  totalPriceRupees: string
  deliveryDays: string
  validUntil: string
  paymentTerms: string
  persistedItemCount: number
  items: IntegrationQuotationEditItem[]
}

export interface QuotationBackendDocumentRecord {
  id: string
  quotationId: string
  originalFilename: string
  contentType: 'application/pdf'
  fileSizeBytes: number
  documentHash: string
  createdAt: string
}

export type QuotationExtractionStatus =
  | 'processing'
  | 'extracted'
  | 'needs_review'
  | 'failed'

export type QuotationExtractionReviewStatus = 'pending' | 'reviewed'

export interface QuotationExtractionItem {
  description: string | null
  quantity: number | null
  unitPriceMinor: number | null
  lineTotalMinor: number | null
  specifications: Record<string, unknown> | null
  brand: string | null
  model: string | null
  warrantyMonths: number | null
}

export interface QuotationExtractionValidationWarning {
  field: string
  code: string
  message: string
}

export interface QuotationExtractionResult {
  schemaVersion: '1.0'
  quotationId: string
  tenderId: string
  supplierName: string | null
  quotationReference: string | null
  quotationDate: string | null
  currency: 'LKR' | null
  items: QuotationExtractionItem[] | null
  subtotalMinor: number | null
  taxMinor: number | null
  discountMinor: number | null
  totalPriceMinor: number | null
  deliveryDays: number | null
  validUntil: string | null
  paymentTerms: string | null
  extractionConfidence: number | null
  validationWarnings: QuotationExtractionValidationWarning[]
  extractionStatus: 'extracted' | 'needs_review' | 'failed'
  missingFields: string[]
}

export interface QuotationExtractionAttempt {
  extractionId: string
  documentId: string
  quotationId: string
  extractionStatus: QuotationExtractionStatus
  reviewStatus: QuotationExtractionReviewStatus
  result: QuotationExtractionResult | null
  processingTimeMs: number | null
  errorCode: string | null
  completedAt: string | null
}

export interface QuotationConfirmationResult {
  quotationId: string
  documentId: string
  extractionId: string
  confirmedBy: string
  confirmedAt: string
  quotationUpdatedAt: string
  status: string
  isConfirmed: boolean
}

export type QuotationBidSubmissionState =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'ACCEPTED'
  | 'EXPIRED'
  | 'INCONSISTENT'

export interface QuotationBidSubmissionStatus {
  quotationId: string
  tenderId: string
  status: string
  submissionState: QuotationBidSubmissionState
  isConfirmed: boolean
  deadlinePassed: boolean
  quotationUpdatedAt: string
  bidCommitment: string | null
  submissionSequence: number | null
  submittedAt: string | null
  cardanoTxId: string | null
  confirmations: number | null
  explorerUrl: string | null
}

export const QUOTATION_STATUSES = [
  'Draft',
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

export interface QuotationRecord {
  id: string
  quotationReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  purchasingOrganization: string
  supplierId: string
  submissionReference: string
  anonymousLabel: string
  createdAt: string
  updatedAt: string
  submittedAt: string
  tenderDeadline: string
  documentStatus: QuotationDocumentStatus
  status: QuotationSubmissionStatus
  verificationStatus: QuotationVerificationStatus
  isSealedPreDeadline: boolean
  supplierInfo: QuotationSupplierInfo
  items: QuotationLineItem[]
  pricing: QuotationPricingSummary
  deliveryTerms: QuotationDeliveryTerms
  documents: QuotationDocumentMetadata[]
  eligibilityDeclarations: SupplierEligibilityDeclaration
  progress: QuotationProgressStages
  authorizedPostDeadlineSummary?: AuthorizedPostDeadlineSummary
}

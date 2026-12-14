import type {
  EvaluationMethod,
  ProcurementCategory,
  TenderStatus,
} from './procurement'
import type { BackendPublicationState } from './tenderApi'

export interface TenderPublicationStatus {
  tenderId: string
  tenderStatus: string
  ruleVersion: number
  publicationState: BackendPublicationState
  ruleCommitment: string | null
  operationId: string | null
  operationState: string | null
  anchorStatus: string | null
  cardanoTxId: string | null
  confirmations: number
  network: string | null
  explorerUrl: string | null
  submissionDeadline: string
  publishedAt: string | null
  deadlinePassed: boolean
}

export interface TenderItem {
  id: string
  position?: number
  name: string
  description: string
  quantity: number
  unit: string
  technicalSpecifications: string
  requiredSpecificationsMap?: Record<string, string | number | boolean>
  minimumWarranty: string
  minWarrantyMonths?: number
  additionalRequirements: string
}

export interface SupplierEligibilityRequirements {
  verifiedBusinessRegistration: boolean
  minimumYearsExperience: number
  minimumWarrantyYears: number
  maxDeliveryDays: number
  requiredCertifications: string[]
  supportingDocuments: string[]
  financialEligibilityNote: string
}

export interface TenderEvaluationCriteria {
  primaryMethod: EvaluationMethod
  requireMandatoryEligibility: boolean
  requireTechnicalCompliance: boolean
  rulesLockedInDemo: boolean
  futureWeightedScoringPreview: {
    technicalWeight: number
    priceWeight: number
    deliveryWeight: number
  }
}

export interface TenderProgressStages {
  draftCreated: boolean
  tenderPublished: boolean
  quotationsReceived: boolean
  submissionClosed: boolean
  evaluationCompleted: boolean
  supplierAwarded: boolean
  paymentSecured: boolean
  deliveryCompleted: boolean
}

export type TenderClosureUiState =
  | 'NOT_READY'
  | 'READY'
  | 'PENDING'
  | 'RECONCILIATION_REQUIRED'
  | 'CLOSED'
  | 'NO_BIDS'
  | 'INCONSISTENT'

export interface TenderClosureStatus {
  tenderId: string
  tenderStatus: string
  ruleVersion: number
  closureState: TenderClosureUiState
  ruleCommitment: string | null
  frozenBidSet: string | null
  acceptedBidCount: number | null
  cardanoTxId: string | null
  confirmations: number | null
  network: string | null
  explorerUrl: string | null
  submissionDeadline: string
  closedAt: string | null
  deadlinePassed: boolean
  isSimulated?: boolean
}

export interface TenderClosureChecklistItem {
  key:
    | 'authorized_buyer'
    | 'published_revision'
    | 'deadline_reached'
    | 'no_existing_frozen_set'
    | 'no_unresolved_operations'
    | 'accepted_bids_verified'
  label: string
  status: 'passed' | 'blocked' | 'pending_api'
  detail: string
}

export interface TenderClosureSummary {
  state: TenderClosureUiState
  isSimulated: boolean
  isEndpointEnabled: boolean
  deadlinePassed: boolean
  isEmptyTender: boolean
  ruleVersion: number | null
  ruleCommitment: string | null
  acceptedBidCount: number | null
  excludedDraftCount: number | null
  orderedSubmissionRefs: string[]
  frozenBidSetCommitment: string | null
  cardanoTxId: string | null
  confirmations: number | null
  network: string | null
  explorerUrl: string | null
  closedAt: string | null
  canClose: boolean
  isResumableState: boolean
  isRecoveryRequired: boolean
  canEvaluate: boolean
  closureBlockReason: string | null
  evaluationBlockReason: string | null
  checklist: TenderClosureChecklistItem[]
}

export interface Tender {
  id: string
  reference: string
  title: string
  category: ProcurementCategory
  organizationName: string
  department: string
  description: string
  contactPerson: string
  contactEmail: string
  items: TenderItem[]
  maxBudget: number
  currency: 'LKR'
  submissionDeadline: string
  expectedDeliveryDate: string
  deliveryLocation: string
  paymentTerms: string
  commercialConditions: string
  eligibilityRequirements: SupplierEligibilityRequirements
  evaluationCriteria: TenderEvaluationCriteria
  status: TenderStatus
  rawBackendStatus?: string
  buyerOrganizationId?: string
  budgetMinor?: number
  ruleVersion?: number
  ruleCommitment?: string | null
  frozenBidSet?: string | null
  closureState?: TenderClosureUiState
  closureUpdatedAt?: string | null
  closureError?: string | null
  acceptedBidCount?: number | null
  excludedDraftCount?: number | null
  evaluationMethodCode?: string
  criteriaRecords?: Array<{
    id: string
    position: number
    criterionType: string
    name: string
    description: string | null
    parameters: Record<string, string | number | boolean>
  }>
  isSummaryOnly?: boolean
  createdAt: string
  updatedAt: string
  publishedAt?: string
  quotationCount: number | null
  progress: TenderProgressStages
}

export interface TenderFormValues {
  title: string
  category: ProcurementCategory | ''
  organizationName: string
  department: string
  description: string
  contactPerson: string
  contactEmail: string
  items: TenderItem[]
  maxBudget: string
  currency: 'LKR'
  submissionDeadline: string
  expectedDeliveryDate: string
  deliveryLocation: string
  paymentTerms: string
  commercialConditions: string
  eligibilityRequirements: SupplierEligibilityRequirements
  evaluationCriteria: TenderEvaluationCriteria
}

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

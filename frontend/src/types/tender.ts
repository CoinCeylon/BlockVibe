import type {
  EvaluationMethod,
  ProcurementCategory,
  TenderStatus,
} from './procurement'

export interface TenderItem {
  id: string
  name: string
  description: string
  quantity: number
  unit: string
  technicalSpecifications: string
  minimumWarranty: string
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
  createdAt: string
  updatedAt: string
  publishedAt?: string
  quotationCount: number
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

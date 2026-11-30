export const INSPECTION_CHECK_STATUSES = [
  'Not Inspected',
  'Passed',
  'Failed',
  'Manual Review Required',
  'Not Applicable',
] as const

export type InspectionCheckStatus = (typeof INSPECTION_CHECK_STATUSES)[number]

export type InspectionCheckKey =
  | 'correct_product'
  | 'brand_and_model'
  | 'quantity'
  | 'technical_specs'
  | 'physical_condition'
  | 'warranty_compliance'
  | 'delivery_documentation'
  | 'delivery_date'
  | 'additional_requirements'

export interface InspectionCheckItem {
  key: InspectionCheckKey
  label: string
  mandatory: boolean
  requiredBaseline: string
  offeredCommitment: string
  deliveredObservation: string
  status: InspectionCheckStatus
  notes: string
}

export type InspectionFindingFlag =
  | 'Missing Products'
  | 'Damaged Products'
  | 'Incorrect Specifications'
  | 'Clarification Requested'

export interface DeliveryInspectionRecord {
  id: string
  deliveryId: string
  deliveryReference: string
  contractReference: string
  tenderId: string
  tenderReference: string
  inspectorName: string
  status: 'Not Started' | 'In Progress' | 'Completed - Passed' | 'Completed - Issues Found'
  checks: InspectionCheckItem[]
  flags: InspectionFindingFlag[]
  overallSummary: string
  clarificationNote: string | null
  startedAt: string | null
  completedAt: string | null
  updatedAt: string
}

export interface InspectionCompletionValidation {
  allMandatoryInspected: boolean
  allMandatoryPassed: boolean
  blockingIssues: string[]
  canAccept: boolean
}

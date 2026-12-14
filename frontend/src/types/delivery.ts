import type {
  BackendDeliveryStatus,
  BackendInspectionDecision,
} from './deliveryApi'
import type { EscrowStatus } from './escrow'

export type { BackendDeliveryStatus, BackendInspectionDecision }

export const DELIVERY_STATUSES = [
  'Awaiting Preparation',
  'Preparing',
  'Draft',
  'Submitted',
  'Awaiting Inspection',
  'Under Inspection',
  'Correction Required',
  'Rejected',
  'Accepted',
  'Completed',
  'Disputed',
] as const

export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]

export type DeliveryEvidenceCategory =
  | 'Delivery Note'
  | 'Product Photographs'
  | 'Warranty Certificate'
  | 'Packing List'
  | 'Other Supporting Document'

export interface DeliveryEvidenceMetadata {
  id: string
  category: DeliveryEvidenceCategory
  fileName: string
  fileSizeBytes: number
  fileType: string
  selectedInSessionOnly: boolean
  addedAt: string
  note?: string
}

export interface DeliveredItemRecord {
  tenderItemId: string
  requiredProductName: string
  requiredQuantity: number
  unit: string
  requiredSpecs: string
  requiredMinimumWarranty: string
  offeredProductName: string
  offeredBrand: string
  offeredModel: string
  deliveredProductName: string
  deliveredBrandAndModel: string
  deliveredQuantity: number
  serialNumbers: string
  deliveredSpecs: string
  warrantyDuration: string
  itemCondition: 'New / Mint' | 'Minor Packaging Wear' | 'Damaged / Defective'
  deliveryNotes: string
}

export interface DeliveryRecord {
  id: string
  deliveryReference: string
  contractId: string
  contractReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  quotationId: string
  quotationReference: string
  buyerId: string
  buyerName: string
  purchasingOrganization: string
  supplierId: string
  supplierName: string
  expectedDeliveryDate: string
  actualDeliveryDate: string | null
  deliveryLocation: string
  deliveryMethod: string
  deliveryContactPerson: string
  trackingReference: string
  additionalNotes: string
  items: DeliveredItemRecord[]
  evidence: DeliveryEvidenceMetadata[]
  status: DeliveryStatus
  escrowId: string | null
  paymentStatus: EscrowStatus | 'Awaiting Funding'
  hasPartialQuantityWarning: boolean
  submissionCount: number
  submittedAt: string | null
  inspectedAt: string | null
  acceptedAt: string | null
  acceptedBy: string | null
  rejectedAt: string | null
  rejectionReason: string | null
  correctiveActionRequest: string | null
  createdAt: string
  updatedAt: string
}

export interface DeliveryFilterState {
  search: string
  status: DeliveryStatus | 'All'
  sortBy: 'updated_desc' | 'updated_asc' | 'expected_asc'
}

export interface DeliveryLifecycleStage {
  key:
    | 'contract_awarded'
    | 'escrow_funded'
    | 'delivery_prepared'
    | 'delivery_submitted'
    | 'inspection_started'
    | 'delivery_decision'
    | 'payment_authorized'
    | 'payment_released'
    | 'contract_completed'
  label: string
  description: string
  completed: boolean
  isWarning?: boolean
  timestamp: string | null
}

export interface BackendDeliveryItemSummary {
  tenderItemId: string
  quantity: number
  requiredQuantity: number | null
}

export interface BackendDeliverySummary {
  deliveryId: string
  contractId: string
  tenderId: string | null
  supplierOrganizationId: string | null
  deliveryReference: string
  deliveryDate: string
  deliveredItems: BackendDeliveryItemSummary[]
  notes: string | null
  status: BackendDeliveryStatus
  contractStatus: string | null
  escrowReleaseEligible: boolean
  submittedAt: string | null
  updatedAt: string | null
  isEndpointEnabled: boolean
  canSubmitAnother: boolean
  canInspect: boolean
  isSimulated: boolean
}

export interface BackendInspectionItemResult {
  tenderItemId: string
  quantityAccepted: number
  passed: boolean
}

export interface BackendInspectionSummary {
  inspectionId: string | null
  deliveryId: string
  contractId: string
  decision: BackendInspectionDecision | null
  status: BackendDeliveryStatus
  inspectionResults: BackendInspectionItemResult[]
  notes: string | null
  contractStatus: string | null
  escrowReleaseEligible: boolean
  autoReleasesEscrow: false
  inspectedAt: string | null
  inspectedBy: string | null
  isEndpointEnabled: boolean
  isSimulated: boolean
}

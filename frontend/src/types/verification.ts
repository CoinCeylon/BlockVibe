import type {
  BackendTenderVerificationStatus,
  BackendVerificationSelectionStatus,
} from './verificationApi'

export type {
  BackendTenderVerificationStatus,
  BackendVerificationSelectionStatus,
}

export const VERIFICATION_STATUSES = [
  'Not Requested',
  'Credential Required',
  'Pending',
  'Processing',
  'Verified',
  'Failed',
  'Expired',
  'Service Unavailable',
] as const

export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number]

export type VerificationRequirementKey =
  | 'business_registration'
  | 'years_experience'
  | 'required_certifications'
  | 'financial_eligibility'
  | 'warranty_requirement'
  | 'delivery_capability'

export type CredentialSourceType =
  | 'Authenticated Credential'
  | 'Self-Declared Information'
  | 'Commercial Offer Requirement'

export interface VerificationRequirementRecord {
  id: string
  quotationId: string
  quotationReference: string
  submissionReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  supplierId: string
  requirementKey: VerificationRequirementKey
  requirementName: string
  requiredCondition: string
  credentialSourceType: CredentialSourceType
  evidenceType: string
  privateAttributeDescription: string
  publicConditionDescription: string
  status: VerificationStatus
  issuerName?: string
  proofSourceLabel: string
  networkLabel?: string
  midnightProofReference?: string
  midnightTransactionReference?: string
  failureOrReviewReason?: string
  isSimulatedDemo: boolean
  updatedAt: string
}

export interface VerificationRequestHistoryItem {
  id: string
  requestReference: string
  requirementId: string
  quotationId: string
  tenderReference: string
  supplierId: string
  requirementName: string
  outcomeStatus: VerificationStatus
  requestedAt: string
  note: string
  isSimulatedDemo: boolean
}

export interface QuotationSnapshotValues {
  totalAmountLkr: number
  warrantyYears: number
  deliveryDays: number
  quantity: number
}

export interface QuotationIntegrityRecord {
  quotationId: string
  quotationReference: string
  submissionReference: string
  tenderId: string
  originalLocalHash: string
  currentLocalHash: string
  commitmentRegistrationStatus:
    | 'Not Registered on Midnight (Demo Mode)'
    | 'Registered'
  integrityStatus:
    | 'Intact (Local Hash Match)'
    | 'Tampering Detected (Local Mismatch)'
    | 'Unchecked'
  midnightTransactionReference?: string
  originalSnapshot: QuotationSnapshotValues
  demoModifiedSnapshot?: QuotationSnapshotValues | null
  checkedAt: string
}

export interface TenderMidnightVerificationSummary {
  verificationId: string | null
  evaluationId: string | null
  tenderId: string
  status: BackendTenderVerificationStatus
  verificationSource: string | null
  isDemoAuthorized: boolean
  isGeneratedOnly: boolean
  isVerified: boolean
  isGenuineMidnightVerified: boolean
  proofRef: string | null
  ruleCommitment: string | null
  frozenBidSet: string | null
  eligibilityAttestationDigest: string | null
  winnerQuotationId: string | null
  selectionStatus: BackendVerificationSelectionStatus | null
  rawSelectionStatus: string | null
  bidCount: number | null
  circuitVersion: string | null
  network: string | null
  midnightTxId: string | null
  generatedAt: string | null
  verifiedAt: string | null
  errorCode: string | null
  hasCommitmentMismatch: boolean
  commitmentMismatchReason: string | null
  isEndpointEnabled: boolean
  canVerify: boolean
  canAward: false
  canInitializeEscrow: false
  verificationBlockReason: string | null
  isSimulated: boolean
  statusSummaryLabel: string
}

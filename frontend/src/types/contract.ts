import type { BackendContractStatus } from './contractApi'
import type { EscrowStatus } from './escrow'

export type { BackendContractStatus }

export interface AwardedContractRecord {
  id: string
  contractReference: string
  tenderId: string
  tenderReference: string
  tenderTitle: string
  purchasingOrganization: string
  department: string
  quotationId: string
  quotationReference: string
  supplierId: string
  supplierName: string
  contractAmountLkr: number
  awardedAt: string
  deliveryLocation: string
  deliveryDays: number
  expectedDeliveryDate: string
  warrantyDetails: string
  paymentTerms: string
  contractStatus: 'Awarded' | 'In Fulfillment' | 'Completed'
  paymentStatus: EscrowStatus
}

export interface BackendContractSummary {
  contractId: string
  reference: string
  tenderId: string
  evaluationId: string
  quotationId: string
  buyerOrganizationId: string
  supplierOrganizationId: string
  contractValueMinor: number
  contractValueLkr: number
  currency: string
  terms: string | null
  authorizationMode: string | null
  isDemoAuthorized: boolean
  isGenuineMidnightAuthorized: boolean
  awardedAt: string
  deliveryDueAt: string | null
  status: BackendContractStatus
  demoEscrowAmountAda: number
  demoEscrowNetworkLabel: 'Cardano Preprod'
  isSimulated: boolean
}

export interface ContractAwardReadiness {
  isEndpointEnabled: boolean
  canAward: boolean
  alreadyAwarded: boolean
  expectedEvaluationId: string | null
  expectedWinnerQuotationId: string | null
  authorizationSourceLabel: string
  isDemoAuthorizationOnly: boolean
  blockReason: string | null
}

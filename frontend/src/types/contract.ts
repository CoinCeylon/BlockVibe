import type { EscrowStatus } from './escrow'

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

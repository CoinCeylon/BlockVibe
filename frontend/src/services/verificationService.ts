import type {
  QuotationIntegrityRecord,
  QuotationSnapshotValues,
  VerificationRequestHistoryItem,
  VerificationRequirementRecord,
  VerificationStatus,
} from '../types/verification'
import { mockVerificationService } from './mockVerificationService'

export interface VerificationServiceResponse<T> {
  data: T
  isSimulatedDemo: boolean
  message?: string
}

export interface VerificationRequirementsFilter {
  tenderId?: string
  supplierId?: string
  quotationId?: string
}

export interface RequestVerificationInput {
  requirementId: string
  simulatedOutcome?: 'Verified' | 'Failed' | 'Service Unavailable'
  note?: string
}

/**
 * Typed service boundary for future Midnight zero-knowledge proof integration.
 * Do not invent API paths, contract addresses or SDK response formats here;
 * coordinate schemas with the Midnight and backend developers.
 */
export interface MidnightVerificationAdapter {
  getVerificationRequirements(
    filter?: VerificationRequirementsFilter,
  ): Promise<VerificationServiceResponse<VerificationRequirementRecord[]>>

  requestVerification(
    input: RequestVerificationInput,
  ): Promise<VerificationServiceResponse<VerificationRequirementRecord>>

  getVerificationStatus(
    requirementId: string,
  ): Promise<VerificationServiceResponse<VerificationStatus>>

  getVerificationResult(
    requirementId: string,
  ): Promise<VerificationServiceResponse<VerificationRequirementRecord | null>>

  getVerificationHistory(
    supplierId?: string,
  ): Promise<VerificationServiceResponse<VerificationRequestHistoryItem[]>>

  getQuotationCommitment(
    quotationId: string,
  ): Promise<VerificationServiceResponse<QuotationIntegrityRecord | null>>

  verifyQuotationIntegrity(
    quotationId: string,
  ): Promise<VerificationServiceResponse<QuotationIntegrityRecord>>

  simulateTamperingDemo(
    quotationId: string,
    modifiedSnapshot: QuotationSnapshotValues,
  ): Promise<VerificationServiceResponse<QuotationIntegrityRecord>>

  resetTamperingDemo(
    quotationId: string,
  ): Promise<VerificationServiceResponse<QuotationIntegrityRecord>>
}

export const verificationService: MidnightVerificationAdapter =
  mockVerificationService

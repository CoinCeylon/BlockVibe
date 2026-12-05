import {
  isModuleEnabledAndConfigured,
  MODULE_CONTRACTS,
} from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  verificationService,
  type RequestVerificationInput,
  type VerificationRequirementsFilter,
  type VerificationServiceResponse,
} from '../verificationService'
import type {
  QuotationIntegrityRecord,
  VerificationRequirementRecord,
} from '../../types/verification'

export function assertMidnightIntegrationConfigured(): never {
  if (!isModuleEnabledAndConfigured('midnight')) {
    throw createModuleNotConfiguredError(
      'midnight',
      'Midnight ZK verification requires VITE_ENABLE_MIDNIGHT=true and confirmed Compact proof contracts in Integration Mode.',
    )
  }
  throw createModuleNotConfiguredError(
    'midnight',
    MODULE_CONTRACTS.midnight.missingContractNote,
  )
}

export const midnightAdapter = {
  async getVerificationRequirements(
    filter?: VerificationRequirementsFilter,
  ): Promise<VerificationServiceResponse<VerificationRequirementRecord[]>> {
    if (isIntegrationMode()) {
      assertMidnightIntegrationConfigured()
    }
    return verificationService.getVerificationRequirements(filter)
  },

  async requestVerification(
    input: RequestVerificationInput,
  ): Promise<VerificationServiceResponse<VerificationRequirementRecord>> {
    if (isIntegrationMode()) {
      assertMidnightIntegrationConfigured()
    }
    return verificationService.requestVerification(input)
  },

  async verifyQuotationIntegrity(
    quotationId: string,
  ): Promise<VerificationServiceResponse<QuotationIntegrityRecord>> {
    if (isIntegrationMode()) {
      assertMidnightIntegrationConfigured()
    }
    return verificationService.verifyQuotationIntegrity(quotationId)
  },
}

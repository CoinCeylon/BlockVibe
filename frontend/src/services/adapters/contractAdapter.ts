import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type {
  AwardedContractRecord,
  BackendContractSummary,
} from '../../types/contract'
import {
  mapAwardTenderRequest,
  mapContractDtoToSummary,
} from '../../utils/contractAward'
import { createModuleNotConfiguredError, isAppApiError } from '../api/apiErrors'
import {
  assertBuyerAwardAccess,
  assertContractReadAccess,
  contractApi,
} from '../api/contractApi'
import {
  awardTenderToRecommendedSupplier,
  getSupplierContractById,
  getSupplierContracts,
} from '../contractService'

export function assertContractAwardEndpointEnabled(): void {
  if (!FEATURE_FLAGS.enableContractAwardIntegration) {
    throw createModuleNotConfiguredError(
      'backend',
      'Proposed contract award endpoints (POST /tenders/{id}/award, GET /tenders/{id}/contract, GET /contracts/{id}) are disabled by default (VITE_ENABLE_CONTRACT_AWARD=false) until backend confirmation.',
    )
  }
}

export const contractAdapter = {
  isContractAwardEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableContractAwardIntegration
  },

  async getTenderContractStatus(
    tenderId: string,
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<BackendContractSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertContractAwardEndpointEnabled()
    assertContractReadAccess(options.activeOrgId)

    try {
      const dto = await contractApi.getTenderContract(tenderId, signal)
      return mapContractDtoToSummary(dto, { isSimulated: false })
    } catch (err) {
      // An un-awarded tender returns HTTP 404 when no contract has been created yet.
      if (
        isAppApiError(err) &&
        (err.details.statusCode === 404 || err.details.code === 'NOT_FOUND')
      ) {
        return null
      }
      throw err
    }
  },

  async getContractDetailsById(
    contractId: string,
    options: { activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<BackendContractSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertContractAwardEndpointEnabled()
    assertContractReadAccess(options.activeOrgId)

    const dto = await contractApi.getContractById(contractId, signal)
    return mapContractDtoToSummary(dto, { isSimulated: false })
  },

  async awardTenderOperation(
    tenderId: string,
    input: {
      expectedEvaluationId: string
      expectedWinnerQuotationId: string
      terms?: string | null
      role?: UserRole | null
      activeOrgId?: string | null
    },
    signal?: AbortSignal,
  ): Promise<BackendContractSummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo Mode awards contracts locally via mockProcurementStore rather than calling POST /tenders/{id}/award.',
      )
    }

    assertContractAwardEndpointEnabled()
    assertBuyerAwardAccess(input.role, input.activeOrgId)

    const payload = mapAwardTenderRequest({
      expectedEvaluationId: input.expectedEvaluationId,
      expectedWinnerQuotationId: input.expectedWinnerQuotationId,
      terms: input.terms,
    })
    const dto = await contractApi.awardTender(tenderId, payload, signal)
    return mapContractDtoToSummary(dto, { isSimulated: false })
  },

  async awardDemoTender(input: {
    tenderId: string
    quotationId: string
    buyerName: string
  }): Promise<AwardedContractRecord> {
    if (isIntegrationMode()) {
      assertContractAwardEndpointEnabled()
      throw createModuleNotConfiguredError(
        'backend',
        'Integration Mode requires authoritative evaluation and verification prerequisites via awardTenderOperation.',
      )
    }
    return awardTenderToRecommendedSupplier(input)
  },

  async getDemoSupplierContracts(
    supplierId: string,
  ): Promise<AwardedContractRecord[]> {
    if (isIntegrationMode()) {
      return []
    }
    return getSupplierContracts(supplierId)
  },

  async getDemoSupplierContractById(
    contractId: string,
    supplierId: string,
  ): Promise<{ contract: AwardedContractRecord | null; accessDenied: boolean }> {
    if (isIntegrationMode()) {
      return { contract: null, accessDenied: false }
    }
    return getSupplierContractById(contractId, supplierId)
  },
}

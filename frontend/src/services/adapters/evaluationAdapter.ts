import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { AwardedContractRecord } from '../../types/contract'
import type { UserRole } from '../../types/common'
import type {
  BackendEvaluationStateSummary,
  TenderEvaluationResult,
} from '../../types/evaluation'
import {
  mapEvaluateTenderRequest,
  mapEvaluationDtoToSummary,
} from '../../utils/backendEvaluation'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  assertBuyerEvaluationAccess,
  evaluationApi,
} from '../api/evaluationApi'
import { awardTenderToRecommendedSupplier } from '../contractService'
import { getTenderEvaluation } from '../evaluationService'

function assertAuthoritativeBackendEvaluation(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Authoritative backend evaluation and contract award endpoints are not confirmed. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

function assertTenderEvaluationEndpointEnabled(): void {
  if (!FEATURE_FLAGS.enableTenderEvaluationIntegration) {
    throw createModuleNotConfiguredError(
      'backend',
      'Proposed tender evaluation endpoints (POST /tenders/{id}/evaluate, GET /tenders/{id}/evaluation) are disabled by default (VITE_ENABLE_TENDER_EVALUATION=false) until backend confirmation.',
    )
  }
}

export const evaluationAdapter = {
  isEvaluationEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableTenderEvaluationIntegration
  },

  async getTenderEvaluation(
    tenderId: string,
    reviewerIdentity: string,
  ): Promise<TenderEvaluationResult> {
    if (isIntegrationMode()) {
      assertAuthoritativeBackendEvaluation()
    }
    return getTenderEvaluation(tenderId, reviewerIdentity)
  },

  async getBackendEvaluationStatus(
    tenderId: string,
    options: {
      role?: UserRole | null
      expectedFrozenBidSet?: string | null
    } = {},
    signal?: AbortSignal,
  ): Promise<BackendEvaluationStateSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertTenderEvaluationEndpointEnabled()
    assertBuyerEvaluationAccess(options.role)
    const dto = await evaluationApi.getEvaluationStatus(tenderId, signal)
    return mapEvaluationDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      expectedFrozenBidSet: options.expectedFrozenBidSet,
      isSimulated: false,
    })
  },

  async evaluateTenderOperation(
    tenderId: string,
    expectedFrozenBidSet: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<BackendEvaluationStateSummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo Mode evaluates tenders locally rather than calling POST /tenders/{id}/evaluate.',
      )
    }

    assertTenderEvaluationEndpointEnabled()
    assertBuyerEvaluationAccess(options.role)
    const payload = mapEvaluateTenderRequest(expectedFrozenBidSet)
    const dto = await evaluationApi.evaluateTender(tenderId, payload, signal)
    return mapEvaluationDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      expectedFrozenBidSet,
      isSimulated: false,
    })
  },

  async awardTender(input: {
    tenderId: string
    quotationId: string
    buyerName: string
  }): Promise<AwardedContractRecord> {
    if (isIntegrationMode()) {
      assertAuthoritativeBackendEvaluation()
    }
    return awardTenderToRecommendedSupplier(input)
  },
}

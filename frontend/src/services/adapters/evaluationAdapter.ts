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

function rejectDemoEvaluationInIntegration(): never {
  throw createModuleNotConfiguredError(
    'backend',
    'Local demo evaluation and award operations are not available in Integration Mode. Use the dedicated backend lifecycle adapters.',
  )
}

function isTenderEvaluationEndpointEnabled(): boolean {
  return (
    isIntegrationMode() &&
    FEATURE_FLAGS.enableBackendApi &&
    FEATURE_FLAGS.enableTenderEvaluationIntegration
  )
}

function assertTenderEvaluationEndpointEnabled(): void {
  if (!isTenderEvaluationEndpointEnabled()) {
    throw createModuleNotConfiguredError(
      'backend',
      'Confirmed tender evaluation endpoints (POST /tenders/{id}/evaluate, GET /tenders/{id}/evaluation) remain disabled by default (VITE_ENABLE_TENDER_EVALUATION=false) until coordinated integration approval.',
    )
  }
}

export const evaluationAdapter = {
  isEvaluationEndpointEnabled(): boolean {
    return isTenderEvaluationEndpointEnabled()
  },

  async getTenderEvaluation(
    tenderId: string,
    reviewerIdentity: string,
  ): Promise<TenderEvaluationResult> {
    if (isIntegrationMode()) {
      rejectDemoEvaluationInIntegration()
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
      expectedFrozenBidSet: payload.expected_frozen_bid_set,
      isSimulated: false,
    })
  },

  async awardTender(input: {
    tenderId: string
    quotationId: string
    buyerName: string
  }): Promise<AwardedContractRecord> {
    if (isIntegrationMode()) {
      rejectDemoEvaluationInIntegration()
    }
    return awardTenderToRecommendedSupplier(input)
  },
}

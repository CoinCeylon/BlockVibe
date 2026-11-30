import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import { awardTenderToRecommendedSupplier } from '../contractService'
import { getTenderEvaluation } from '../evaluationService'
import type { AwardedContractRecord } from '../../types/contract'
import type { TenderEvaluationResult } from '../../types/evaluation'

function assertAuthoritativeBackendEvaluation(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Authoritative backend evaluation and contract award endpoints are not confirmed. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

export const evaluationAdapter = {
  async getTenderEvaluation(
    tenderId: string,
    reviewerIdentity: string,
  ): Promise<TenderEvaluationResult> {
    if (isIntegrationMode()) {
      assertAuthoritativeBackendEvaluation()
    }
    return getTenderEvaluation(tenderId, reviewerIdentity)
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

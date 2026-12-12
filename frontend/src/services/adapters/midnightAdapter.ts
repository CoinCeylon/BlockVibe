import {
  isModuleEnabledAndConfigured,
  MODULE_CONTRACTS,
} from '../../config/apiConfig'
import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type { TenderEvaluationResult } from '../../types/evaluation'
import type { Tender } from '../../types/tender'
import type {
  BackendTenderVerificationStatus,
  QuotationIntegrityRecord,
  TenderMidnightVerificationSummary,
  VerificationRequirementRecord,
} from '../../types/verification'
import type { TenderVerificationResponseDto } from '../../types/verificationApi'
import {
  mapTenderVerificationDtoToSummary,
  mapTriggerTenderVerificationRequest,
} from '../../utils/tenderVerification'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  assertBuyerVerificationAccess,
  verificationApi,
} from '../api/verificationApi'
import {
  verificationService,
  type RequestVerificationInput,
  type VerificationRequirementsFilter,
  type VerificationServiceResponse,
} from '../verificationService'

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

export function assertTenderVerificationEndpointEnabled(): void {
  if (!FEATURE_FLAGS.enableMidnightVerificationIntegration) {
    throw createModuleNotConfiguredError(
      'midnight',
      'Proposed tender-level Midnight verification endpoints (POST /tenders/{id}/verification, GET /tenders/{id}/verification) are disabled by default (VITE_ENABLE_MIDNIGHT_VERIFICATION=false) until backend confirmation.',
    )
  }
}

export const midnightAdapter = {
  isTenderVerificationEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableMidnightVerificationIntegration
  },

  async getTenderVerificationStatus(
    tenderId: string,
    options: {
      role?: UserRole | null
      expectedEvaluationId?: string | null
      expectedFrozenBidSet?: string | null
    } = {},
    signal?: AbortSignal,
  ): Promise<TenderMidnightVerificationSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertTenderVerificationEndpointEnabled()
    assertBuyerVerificationAccess(options.role)
    const dto = await verificationApi.getTenderVerification(tenderId, signal)
    return mapTenderVerificationDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      expectedEvaluationId: options.expectedEvaluationId,
      expectedFrozenBidSet: options.expectedFrozenBidSet,
      isSimulated: false,
    })
  },

  async triggerTenderVerificationOperation(
    tenderId: string,
    expectedEvaluationId: string,
    expectedFrozenBidSet: string,
    options: { role?: UserRole | null } = {},
    signal?: AbortSignal,
  ): Promise<TenderMidnightVerificationSummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'midnight',
        'Demo Mode simulates tender verification locally rather than calling POST /tenders/{id}/verification.',
      )
    }

    assertTenderVerificationEndpointEnabled()
    assertBuyerVerificationAccess(options.role)
    const payload = mapTriggerTenderVerificationRequest({
      expectedEvaluationId,
      expectedFrozenBidSet,
    })
    const dto = await verificationApi.triggerTenderVerification(
      tenderId,
      payload,
      signal,
    )
    return mapTenderVerificationDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: options.role,
      expectedEvaluationId,
      expectedFrozenBidSet,
      isSimulated: false,
    })
  },

  buildDemoTenderVerificationSummary(input: {
    tender: Tender
    evaluation: TenderEvaluationResult | null
    simulatedStatus?: BackendTenderVerificationStatus
    timestamp?: string
  }): TenderMidnightVerificationSummary {
    const status =
      input.simulatedStatus ??
      (input.evaluation?.noEligibleBids ? 'NOT_APPLICABLE' : 'NOT_STARTED')
    const selectionStatus = input.evaluation?.noEligibleBids
      ? 'NO_ELIGIBLE_BID'
      : input.evaluation?.recommendedQuotationId
        ? 'WINNER_SELECTED'
        : null
    const ts = input.timestamp ?? new Date().toISOString()

    // Demo simulation strictly withholds genuine cryptographic proof references and tx hashes.
    const demoDto: TenderVerificationResponseDto = {
      verification_id: status === 'NOT_STARTED' ? null : `demo-ver-${input.tender.id}`,
      evaluation_id: input.evaluation?.evaluationId ?? `demo-eval-${input.tender.id}`,
      tender_id: input.tender.id,
      status,
      verification_source: status === 'NOT_STARTED' ? null : 'DEMO',
      proof_ref: null,
      rule_commitment: input.tender.ruleCommitment ?? null,
      frozen_bid_set:
        input.evaluation?.frozenBidSet ?? input.tender.frozenBidSet ?? null,
      eligibility_attestation_digest: null,
      winner_quotation_id:
        selectionStatus === 'WINNER_SELECTED'
          ? (input.evaluation?.recommendedQuotationId ?? null)
          : null,
      selection_status: selectionStatus,
      bid_count: input.evaluation?.consideredCount ?? null,
      circuit_version: null,
      network: 'Offline Demo Simulation',
      midnight_tx_id: null,
      generated_at:
        status === 'GENERATED' || status === 'VERIFIED' ? ts : null,
      verified_at: status === 'VERIFIED' ? ts : null,
      error_code:
        status === 'FAILED' ? 'DEMO_SIMULATED_VERIFICATION_FAILURE' : null,
    }

    return mapTenderVerificationDtoToSummary(demoDto, {
      isSimulated: true,
      isEndpointEnabled: false,
      activeRole: 'buyer',
    })
  },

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

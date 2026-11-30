import {
  isModuleEnabledAndConfigured,
  MODULE_CONTRACTS,
} from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  aiService,
  type AIServiceAdapter,
  type AIServiceResponse,
  type RequestAnalysisInput,
} from '../aiService'
import type { DocumentAnalysisRecord } from '../../types/analysis'

export function assertAiIntegrationConfigured(): never {
  if (!isModuleEnabledAndConfigured('ai')) {
    throw createModuleNotConfiguredError(
      'ai',
      'AI Document Analysis requires VITE_ENABLE_AI=true and confirmed AI backend endpoints in Integration Mode.',
    )
  }
  throw createModuleNotConfiguredError(
    'ai',
    MODULE_CONTRACTS.ai.missingContractNote,
  )
}

export const aiAdapter: Pick<
  AIServiceAdapter,
  'getAnalysisByQuotationId' | 'requestAnalysis'
> = {
  async getAnalysisByQuotationId(
    quotationId: string,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord | null>> {
    if (isIntegrationMode()) {
      assertAiIntegrationConfigured()
    }
    return aiService.getAnalysisByQuotationId(quotationId)
  },

  async requestAnalysis(
    input: RequestAnalysisInput,
  ): Promise<AIServiceResponse<DocumentAnalysisRecord>> {
    if (isIntegrationMode()) {
      assertAiIntegrationConfigured()
    }
    return aiService.requestAnalysis(input)
  },
}

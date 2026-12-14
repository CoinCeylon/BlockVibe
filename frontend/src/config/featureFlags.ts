import { ENV_CONFIG } from './env'

export function isDemoMode(): boolean {
  return ENV_CONFIG.appMode === 'demo'
}

export function isIntegrationMode(): boolean {
  return ENV_CONFIG.appMode === 'integration'
}

export const FEATURE_FLAGS = {
  demoMode: isDemoMode(),
  integrationMode: isIntegrationMode(),
  enableBackendApi: isIntegrationMode() && ENV_CONFIG.apiBaseUrl.length > 0,
  enableAiIntegration: isIntegrationMode() && ENV_CONFIG.enableAi,
  enableMidnightIntegration: isIntegrationMode() && ENV_CONFIG.enableMidnight,
  enableCardanoIntegration: isIntegrationMode() && ENV_CONFIG.enableCardano,
  enableBidSubmissionIntegration:
    isIntegrationMode() && ENV_CONFIG.enableBidSubmission,
  enableTenderClosureIntegration:
    isIntegrationMode() && ENV_CONFIG.enableTenderClosure,
  enableTenderEvaluationIntegration:
    isIntegrationMode() && ENV_CONFIG.enableTenderEvaluation,
  enableMidnightVerificationIntegration:
    isIntegrationMode() && ENV_CONFIG.enableMidnightVerification,
  enableContractAwardIntegration:
    isIntegrationMode() && ENV_CONFIG.enableContractAward,
  enableEscrowIntegration:
    isIntegrationMode() && ENV_CONFIG.enableEscrowIntegration,
  enableDeliveryIntegration:
    isIntegrationMode() && ENV_CONFIG.enableDeliveryIntegration,
  enableAuditorIntegration:
    isIntegrationMode() && ENV_CONFIG.enableAuditorIntegration,
} as const

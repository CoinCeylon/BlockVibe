import { ENV_CONFIG } from '../config/env'
import { FEATURE_FLAGS } from '../config/featureFlags'
import type { AppExecutionMode } from '../types/integration'

export interface UseIntegrationModeResult {
  mode: AppExecutionMode
  isDemoMode: boolean
  isIntegrationMode: boolean
  featureFlags: typeof FEATURE_FLAGS
  cardanoNetwork: typeof ENV_CONFIG.cardanoNetwork
}

export function useIntegrationMode(): UseIntegrationModeResult {
  return {
    mode: ENV_CONFIG.appMode,
    isDemoMode: FEATURE_FLAGS.demoMode,
    isIntegrationMode: FEATURE_FLAGS.integrationMode,
    featureFlags: FEATURE_FLAGS,
    cardanoNetwork: ENV_CONFIG.cardanoNetwork,
  }
}

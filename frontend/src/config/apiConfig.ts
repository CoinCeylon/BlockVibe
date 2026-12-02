import { ENV_CONFIG } from './env'
import { FEATURE_FLAGS } from './featureFlags'
import {
  MODULE_CONTRACTS,
  normalizeEndpointPathWithBase,
  type ModuleIntegrationContract,
} from './moduleContracts'
import type { IntegrationModuleKey } from '../types/integration'

export { MODULE_CONTRACTS, type ModuleIntegrationContract }

export function isModuleEnabledAndConfigured(key: IntegrationModuleKey): boolean {
  if (!FEATURE_FLAGS.integrationMode) return false
  switch (key) {
    case 'backend':
      return FEATURE_FLAGS.enableBackendApi
    case 'ai':
      return FEATURE_FLAGS.enableAiIntegration && FEATURE_FLAGS.enableBackendApi
    case 'midnight':
      return FEATURE_FLAGS.enableMidnightIntegration
    case 'cardano':
      return FEATURE_FLAGS.enableCardanoIntegration
  }
}

export function getApiBaseUrl(): string {
  return ENV_CONFIG.apiBaseUrl.replace(/\/+$/, '')
}

export function normalizeEndpointPath(path: string): string {
  return normalizeEndpointPathWithBase(path, getApiBaseUrl())
}

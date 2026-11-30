import {
  getApiBaseUrl,
  isModuleEnabledAndConfigured,
  MODULE_CONTRACTS,
} from '../../config/apiConfig'
import { FEATURE_FLAGS } from '../../config/featureFlags'
import type {
  IntegrationModuleKey,
  IntegrationStatusItem,
} from '../../types/integration'
import { apiClient } from '../api/apiClient'

async function resolveModuleStatus(
  key: IntegrationModuleKey,
): Promise<IntegrationStatusItem> {
  const contract = MODULE_CONTRACTS[key]
  const now = new Date().toISOString()

  if (!FEATURE_FLAGS.integrationMode) {
    return {
      key,
      label: contract.label,
      status: 'Demo Mode',
      maturity: key === 'cardano' ? 'Adapter ready' : 'Mock only',
      endpointConfigured: false,
      detail: 'Running in local Demo Mode with synthetic records.',
      lastCheckedAt: now,
    }
  }

  const configured = isModuleEnabledAndConfigured(key)
  if (!configured || !contract.contractConfirmed || !contract.confirmedHealthPath) {
    return {
      key,
      label: contract.label,
      status: 'Not Configured',
      maturity: 'Adapter ready',
      endpointConfigured: Boolean(getApiBaseUrl()) && contract.contractConfirmed,
      detail: contract.missingContractNote,
      lastCheckedAt: now,
    }
  }

  try {
    await apiClient.get(
      contract.confirmedHealthPath,
      { timeoutMs: 4000 },
      contract.label,
    )
    return {
      key,
      label: contract.label,
      status: 'Connected',
      maturity: 'Partially integrated',
      endpointConfigured: true,
      detail: 'Health endpoint responded cleanly.',
      lastCheckedAt: now,
    }
  } catch (err) {
    return {
      key,
      label: contract.label,
      status: 'Unavailable',
      maturity: 'Adapter ready',
      endpointConfigured: true,
      detail:
        err instanceof Error
          ? err.message
          : `${contract.label} is unreachable.`,
      lastCheckedAt: now,
    }
  }
}

export async function checkAllIntegrationStatuses(): Promise<
  IntegrationStatusItem[]
> {
  const keys: IntegrationModuleKey[] = ['backend', 'ai', 'midnight', 'cardano']
  return Promise.all(keys.map((key) => resolveModuleStatus(key)))
}

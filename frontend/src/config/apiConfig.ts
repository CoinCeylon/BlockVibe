import type { IntegrationModuleKey } from '../types/integration'
import { ENV_CONFIG } from './env'
import { FEATURE_FLAGS } from './featureFlags'

export interface ModuleIntegrationContract {
  key: IntegrationModuleKey
  label: string
  /**
   * Confirmed REST/RPC path or health path when published by the module owner.
   * Remains null until teammate files/documentation confirm exact paths and schemas.
   */
  confirmedHealthPath: string | null
  contractConfirmed: boolean
  missingContractNote: string
}

/**
 * Tracks confirmed teammate integration boundaries from repository inspection.
 * backend/, ai/, blockchain/midnight/, and blockchain/cardano/ currently contain only .gitkeep
 * on branch feature/frontend, so endpoints are explicitly unconfirmed rather than invented.
 */
export const MODULE_CONTRACTS: Record<
  IntegrationModuleKey,
  ModuleIntegrationContract
> = {
  backend: {
    key: 'backend',
    label: 'FastAPI Backend',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting FastAPI endpoint schema, auth session contract, and OpenAPI spec in backend/.',
  },
  ai: {
    key: 'ai',
    label: 'AI Document Analysis',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting AI extraction/comparison request, job polling, and confidence schema in ai/.',
  },
  midnight: {
    key: 'midnight',
    label: 'Midnight ZK Verification',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting Compact contract deployment, commitment serialization, and proof submission flow in blockchain/midnight/.',
  },
  cardano: {
    key: 'cardano',
    label: 'Cardano Escrow & Preprod',
    confirmedHealthPath: null,
    contractConfirmed: false,
    missingContractNote:
      'Awaiting Aiken validator address, datum/redeemer schema, and transaction builder endpoints in blockchain/cardano/.',
  },
}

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

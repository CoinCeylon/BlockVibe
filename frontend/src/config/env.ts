import type { AppExecutionMode } from '../types/integration'

function parseBooleanEnv(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === '') return fallback
  return value.trim().toLowerCase() === 'true'
}

function parseAppMode(value: string | undefined): AppExecutionMode {
  return value?.trim().toLowerCase() === 'integration' ? 'integration' : 'demo'
}

function parseCardanoNetwork(value: string | undefined): 'preprod' {
  // Mainnet is explicitly disallowed in Phase 10; always constrain to preprod testnet.
  if (value?.trim().toLowerCase() === 'preprod') return 'preprod'
  return 'preprod'
}

function parseTimeoutMs(value: string | undefined): number {
  const parsed = Number.parseInt(value ?? '', 10)
  if (!Number.isFinite(parsed) || parsed < 1000) return 15000
  return Math.min(parsed, 120000)
}

export const ENV_CONFIG = {
  appName: (import.meta.env.VITE_APP_NAME as string | undefined)?.trim() || 'FairTender',
  appMode: parseAppMode(import.meta.env.VITE_APP_MODE as string | undefined),
  apiBaseUrl: ((import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '').trim(),
  enableAi: parseBooleanEnv(import.meta.env.VITE_ENABLE_AI as string | undefined, false),
  enableMidnight: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_MIDNIGHT as string | undefined,
    false,
  ),
  enableCardano: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_CARDANO as string | undefined,
    false,
  ),
  enableBidSubmission: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_BID_SUBMISSION as string | undefined,
    false,
  ),
  enableTenderClosure: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_TENDER_CLOSURE as string | undefined,
    false,
  ),
  enableTenderEvaluation: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_TENDER_EVALUATION as string | undefined,
    false,
  ),
  enableMidnightVerification: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_MIDNIGHT_VERIFICATION as string | undefined,
    false,
  ),
  enableContractAward: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_CONTRACT_AWARD as string | undefined,
    false,
  ),
  enableEscrowIntegration: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_ESCROW_INTEGRATION as string | undefined,
    false,
  ),
  enableDeliveryIntegration: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_DELIVERY_INTEGRATION as string | undefined,
    false,
  ),
  enableAuditorIntegration: parseBooleanEnv(
    import.meta.env.VITE_ENABLE_AUDITOR_INTEGRATION as string | undefined,
    false,
  ),
  cardanoNetwork: parseCardanoNetwork(
    import.meta.env.VITE_CARDANO_NETWORK as string | undefined,
  ),
  requestTimeoutMs: parseTimeoutMs(
    import.meta.env.VITE_REQUEST_TIMEOUT_MS as string | undefined,
  ),
} as const

export type AppExecutionMode = 'demo' | 'integration'

export type IntegrationModuleKey =
  | 'backend'
  | 'ai'
  | 'midnight'
  | 'cardano'

export type ServiceHealthStatus =
  | 'Demo Mode'
  | 'Connected'
  | 'Not Configured'
  | 'Unavailable'
  | 'Error'

export type IntegrationMaturityLevel =
  | 'Mock only'
  | 'Adapter ready'
  | 'Partially integrated'
  | 'Integrated and tested'

export interface IntegrationStatusItem {
  key: IntegrationModuleKey
  label: string
  status: ServiceHealthStatus
  maturity: IntegrationMaturityLevel
  endpointConfigured: boolean
  detail: string
  lastCheckedAt: string | null
}

import { getApiBaseUrl } from '../../config/apiConfig'
import { ENV_CONFIG } from '../../config/env'
import { createApiClient } from './httpClientCore'

export const apiClient = createApiClient({
  getBaseUrl: getApiBaseUrl,
  defaultTimeoutMs: ENV_CONFIG.requestTimeoutMs,
})

export const {
  registerAuthHeaderProvider,
  registerUnauthorizedHandler,
  registerTokenRefreshHandler,
  setAdapter: setApiClientTestAdapter,
} = apiClient

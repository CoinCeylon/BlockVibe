import { apiClient } from './apiClient'
import { createAuthApi } from './authApiCore'

export { createAuthApi }
export const authApi = createAuthApi(apiClient)

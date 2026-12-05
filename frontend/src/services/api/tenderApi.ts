import { apiClient } from './apiClient'
import { createTenderApi } from './tenderApiCore'

export { createTenderApi }
export const tenderApi = createTenderApi(apiClient)

import { apiClient } from './apiClient'
import { createAuditorApi } from './auditorApiCore'

export { assertAuditorAccess, createAuditorApi } from './auditorApiCore'
export const auditorApi = createAuditorApi(apiClient)

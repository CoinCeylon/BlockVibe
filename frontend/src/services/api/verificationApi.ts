import { apiClient } from './apiClient'
import { createVerificationApi } from './verificationApiCore'

export {
  assertBuyerVerificationAccess,
  createVerificationApi,
} from './verificationApiCore'
export const verificationApi = createVerificationApi(apiClient)

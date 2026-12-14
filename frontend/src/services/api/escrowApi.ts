import { apiClient } from './apiClient'
import { createEscrowApi } from './escrowApiCore'

export {
  assertBuyerEscrowActionAccess,
  assertEscrowReadAccess,
  createEscrowApi,
} from './escrowApiCore'
export const escrowApi = createEscrowApi(apiClient)

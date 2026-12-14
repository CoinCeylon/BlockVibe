import { apiClient } from './apiClient'
import { createContractApi } from './contractApiCore'

export {
  assertBuyerAwardAccess,
  assertContractReadAccess,
  createContractApi,
} from './contractApiCore'
export const contractApi = createContractApi(apiClient)

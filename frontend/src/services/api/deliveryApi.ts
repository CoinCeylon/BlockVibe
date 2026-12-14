import { apiClient } from './apiClient'
import { createDeliveryApi } from './deliveryApiCore'

export {
  assertBuyerInspectionAccess,
  assertDeliveryReadAccess,
  assertSupplierDeliveryAccess,
  createDeliveryApi,
} from './deliveryApiCore'
export const deliveryApi = createDeliveryApi(apiClient)

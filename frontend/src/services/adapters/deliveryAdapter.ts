import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  getBuyerDeliveries as getDemoBuyerDeliveries,
  getSupplierDeliveries as getDemoSupplierDeliveries,
} from '../deliveryService'
import type { DeliveryRecord } from '../../types/delivery'

function assertDeliveryBackendContract(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Delivery & Inspection Integration Mode requires confirmed FastAPI endpoints. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

export const deliveryAdapter = {
  async getBuyerDeliveries(): Promise<DeliveryRecord[]> {
    if (isIntegrationMode()) {
      assertDeliveryBackendContract()
    }
    return getDemoBuyerDeliveries()
  },

  async getSupplierDeliveries(supplierId: string): Promise<DeliveryRecord[]> {
    if (isIntegrationMode()) {
      assertDeliveryBackendContract()
    }
    return getDemoSupplierDeliveries(supplierId)
  },
}

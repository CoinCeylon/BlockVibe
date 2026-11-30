import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  getQuotationById as getDemoQuotationById,
  getQuotationsByTenderId as getDemoQuotationsByTenderId,
} from '../quotationService'
import type { QuotationRecord } from '../../types/quotation'

function assertQuotationBackendContract(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Quotation & Document Upload endpoints are not yet confirmed. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

export const quotationAdapter = {
  async getQuotationsByTenderId(tenderId: string): Promise<QuotationRecord[]> {
    if (isIntegrationMode()) {
      assertQuotationBackendContract()
    }
    return getDemoQuotationsByTenderId(tenderId)
  },

  async getQuotationById(id: string): Promise<QuotationRecord | null> {
    if (isIntegrationMode()) {
      assertQuotationBackendContract()
    }
    return getDemoQuotationById(id)
  },
}

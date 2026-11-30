import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  getAvailableTenders as getDemoAvailableTenders,
  getTenderById as getDemoTenderById,
  getTenders as getDemoTenders,
} from '../tenderService'
import type { Tender } from '../../types/tender'

function assertBackendTenderContract(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Tender Integration Mode requires confirmed FastAPI endpoints. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

export const tenderAdapter = {
  async getTenders(): Promise<Tender[]> {
    if (isIntegrationMode()) {
      assertBackendTenderContract()
    }
    return getDemoTenders()
  },

  async getAvailableTenders(): Promise<Tender[]> {
    if (isIntegrationMode()) {
      assertBackendTenderContract()
    }
    return getDemoAvailableTenders()
  },

  async getTenderById(id: string): Promise<Tender | null> {
    if (isIntegrationMode()) {
      assertBackendTenderContract()
    }
    return getDemoTenderById(id)
  },
}

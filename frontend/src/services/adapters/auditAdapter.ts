import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { isIntegrationMode } from '../../config/featureFlags'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  getAuditorProcurementSummaries as getDemoSummaries,
  getAuditRecords as getDemoAuditRecords,
} from '../auditService'
import type {
  AuditorProcurementRecordSummary,
  SharedAuditEventRecord,
} from '../../types/audit'

function assertAuditBackendContract(): never {
  throw createModuleNotConfiguredError(
    'backend',
    `Auditor Integration Mode requires authorized backend audit endpoints. ${MODULE_CONTRACTS.backend.missingContractNote}`,
  )
}

export const auditAdapter = {
  async getAuditRecords(tenderId?: string): Promise<SharedAuditEventRecord[]> {
    if (isIntegrationMode()) {
      assertAuditBackendContract()
    }
    return getDemoAuditRecords(tenderId)
  },

  async getAuditorProcurementSummaries(): Promise<
    AuditorProcurementRecordSummary[]
  > {
    if (isIntegrationMode()) {
      assertAuditBackendContract()
    }
    return getDemoSummaries()
  },
}

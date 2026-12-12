import type { UserRole } from '../../types/common'
import type {
  AuditorTenderEventsResponseDto,
  AuditorTenderRecordsResponseDto,
} from '../../types/auditApi'
import { normalizeAuditorEventsPagination } from '../../utils/auditorIntegration'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Auditor Oversight'

export function assertAuditorAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
): string {
  const orgId =
    activeOrganizationId !== undefined
      ? activeOrganizationId
      : authSession.getActiveOrganizationId()
  if (role !== 'auditor') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only authorized, organization-scoped auditor accounts can inspect auditor oversight records.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified auditor organization context (X-Organization-ID) is required.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function createAuditorApi(client: Pick<HttpClientInstance, 'get'>) {
  return {
    getTenderAuditRecords(
      tenderId: string,
      signal?: AbortSignal,
    ): Promise<AuditorTenderRecordsResponseDto> {
      return client.get<AuditorTenderRecordsResponseDto>(
        `/auditor/tenders/${encodeURIComponent(tenderId)}/records`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    getTenderAuditEvents(
      tenderId: string,
      params?: { limit?: number; offset?: number },
      signal?: AbortSignal,
    ): Promise<AuditorTenderEventsResponseDto> {
      const { limit, offset } = normalizeAuditorEventsPagination(params)
      return client.get<AuditorTenderEventsResponseDto>(
        `/auditor/tenders/${encodeURIComponent(tenderId)}/events?limit=${limit}&offset=${offset}`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },
  }
}

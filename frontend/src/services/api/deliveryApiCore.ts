import type { UserRole } from '../../types/common'
import type {
  ContractDeliveryCreateRequestDto,
  ContractDeliveryResponseDto,
  DeliveryInspectionResponseDto,
  DeliveryInspectRequestDto,
} from '../../types/deliveryApi'
import { DELIVERY_INTEGRATION_TIMEOUT_MS } from '../../utils/deliveryIntegration'
import { AppApiError } from './apiErrors'
import { authSession } from './authSession'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Delivery & Inspection'

export function assertSupplierDeliveryAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
  winningSupplierOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'supplier') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message: 'Only authorized supplier accounts can submit contract deliveries.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified supplier organization context (X-Organization-ID) is required.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (
    winningSupplierOrganizationId &&
    orgId !== winningSupplierOrganizationId
  ) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only the winning awarded supplier organization is permitted to submit delivery for this contract.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function assertBuyerInspectionAccess(
  role?: UserRole | null,
  activeOrganizationId?: string | null,
  contractBuyerOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (role !== 'buyer') {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message: 'Only authorized buyer accounts can inspect contract deliveries.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified buyer organization context (X-Organization-ID) is required.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  if (contractBuyerOrganizationId && orgId !== contractBuyerOrganizationId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'Only the owning buyer organization is authorized to inspect this delivery.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function assertDeliveryReadAccess(
  activeOrganizationId?: string | null,
): string {
  const orgId = activeOrganizationId ?? authSession.getActiveOrganizationId()
  if (!orgId) {
    throw new AppApiError({
      code: 'FORBIDDEN',
      message:
        'An active verified organization context (X-Organization-ID) is required to access contract deliveries.',
      statusCode: 403,
      moduleName: MODULE_NAME,
      retryable: false,
    })
  }
  return orgId
}

export function createDeliveryApi(
  client: Pick<HttpClientInstance, 'get' | 'post'>,
) {
  return {
    listContractDeliveries(
      contractId: string,
      signal?: AbortSignal,
    ): Promise<ContractDeliveryResponseDto[]> {
      return client.get<ContractDeliveryResponseDto[]>(
        `/contracts/${encodeURIComponent(contractId)}/deliveries`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    submitContractDelivery(
      contractId: string,
      payload: ContractDeliveryCreateRequestDto,
      signal?: AbortSignal,
    ): Promise<ContractDeliveryResponseDto> {
      return client.post<
        ContractDeliveryResponseDto,
        ContractDeliveryCreateRequestDto
      >(
        `/contracts/${encodeURIComponent(contractId)}/deliveries`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: DELIVERY_INTEGRATION_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },

    getDeliveryInspection(
      deliveryId: string,
      signal?: AbortSignal,
    ): Promise<DeliveryInspectionResponseDto> {
      return client.get<DeliveryInspectionResponseDto>(
        `/deliveries/${encodeURIComponent(deliveryId)}/inspection`,
        {
          signal,
          includeOrganizationHeader: true,
        },
        MODULE_NAME,
      )
    },

    inspectDelivery(
      deliveryId: string,
      payload: DeliveryInspectRequestDto,
      signal?: AbortSignal,
    ): Promise<DeliveryInspectionResponseDto> {
      return client.post<
        DeliveryInspectionResponseDto,
        DeliveryInspectRequestDto
      >(
        `/deliveries/${encodeURIComponent(deliveryId)}/inspect`,
        payload,
        {
          signal,
          includeOrganizationHeader: true,
          timeoutMs: DELIVERY_INTEGRATION_TIMEOUT_MS,
        },
        MODULE_NAME,
      )
    },
  }
}

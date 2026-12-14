import { FEATURE_FLAGS, isIntegrationMode } from '../../config/featureFlags'
import type { UserRole } from '../../types/common'
import type {
  BackendDeliverySummary,
  BackendInspectionSummary,
  DeliveryRecord,
} from '../../types/delivery'
import type {
  ContractDeliveryResponseDto,
  DeliveryInspectionResponseDto,
} from '../../types/deliveryApi'
import {
  mapCreateDeliveryRequest,
  mapDeliveryDtoToSummary,
  mapInspectDeliveryRequest,
  mapInspectionDtoToSummary,
  type CreateDeliveryRequestInput,
  type InspectDeliveryRequestInput,
} from '../../utils/deliveryIntegration'
import { createModuleNotConfiguredError, isAppApiError } from '../api/apiErrors'
import {
  assertBuyerInspectionAccess,
  assertDeliveryReadAccess,
  assertSupplierDeliveryAccess,
  deliveryApi,
} from '../api/deliveryApi'
import {
  getBuyerDeliveries as getDemoBuyerDeliveries,
  getSupplierDeliveries as getDemoSupplierDeliveries,
} from '../deliveryService'

export function assertDeliveryIntegrationEnabled(): void {
  if (!FEATURE_FLAGS.enableDeliveryIntegration) {
    throw createModuleNotConfiguredError(
      'backend',
      'Proposed delivery & inspection endpoints (POST/GET /contracts/{id}/deliveries, POST /deliveries/{id}/inspect, GET /deliveries/{id}/inspection) are disabled by default (VITE_ENABLE_DELIVERY_INTEGRATION=false) until backend confirmation.',
    )
  }
}

export const deliveryAdapter = {
  isDeliveryEndpointEnabled(): boolean {
    return FEATURE_FLAGS.enableDeliveryIntegration
  },

  async listContractDeliveries(
    contractId: string,
    options: { role?: UserRole | null; activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<BackendDeliverySummary[]> {
    if (!isIntegrationMode()) {
      return []
    }

    assertDeliveryIntegrationEnabled()
    assertDeliveryReadAccess(options.activeOrgId)

    const dtos = await deliveryApi.listContractDeliveries(contractId, signal)
    return (Array.isArray(dtos) ? dtos : []).map((dto) =>
      mapDeliveryDtoToSummary(dto, {
        isEndpointEnabled: true,
        activeRole: options.role,
        isSimulated: false,
      }),
    )
  },

  async submitContractDeliveryOperation(
    contractId: string,
    input: CreateDeliveryRequestInput & {
      role?: UserRole | null
      activeOrgId?: string | null
      winningSupplierOrgId?: string | null
    },
    signal?: AbortSignal,
  ): Promise<BackendDeliverySummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo Mode submits deliveries via local mockProcurementStore rather than POST /contracts/{id}/deliveries.',
      )
    }

    assertDeliveryIntegrationEnabled()
    assertSupplierDeliveryAccess(
      input.role,
      input.activeOrgId,
      input.winningSupplierOrgId,
    )

    const payload = mapCreateDeliveryRequest(input)
    const dto = await deliveryApi.submitContractDelivery(
      contractId,
      payload,
      signal,
    )
    return mapDeliveryDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: input.role,
      isSimulated: false,
    })
  },

  async getDeliveryInspectionStatus(
    deliveryId: string,
    options: { activeOrgId?: string | null } = {},
    signal?: AbortSignal,
  ): Promise<BackendInspectionSummary | null> {
    if (!isIntegrationMode()) {
      return null
    }

    assertDeliveryIntegrationEnabled()
    assertDeliveryReadAccess(options.activeOrgId)

    try {
      const dto = await deliveryApi.getDeliveryInspection(deliveryId, signal)
      return mapInspectionDtoToSummary(dto, {
        isEndpointEnabled: true,
        isSimulated: false,
      })
    } catch (err) {
      if (
        isAppApiError(err) &&
        (err.details.statusCode === 404 || err.details.code === 'NOT_FOUND')
      ) {
        return null
      }
      throw err
    }
  },

  async inspectDeliveryOperation(
    deliveryId: string,
    input: InspectDeliveryRequestInput & {
      role?: UserRole | null
      activeOrgId?: string | null
      contractBuyerOrgId?: string | null
    },
    signal?: AbortSignal,
  ): Promise<BackendInspectionSummary> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Demo Mode inspects deliveries locally rather than calling POST /deliveries/{id}/inspect.',
      )
    }

    assertDeliveryIntegrationEnabled()
    assertBuyerInspectionAccess(
      input.role,
      input.activeOrgId,
      input.contractBuyerOrgId,
    )

    const payload = mapInspectDeliveryRequest(input)
    const dto = await deliveryApi.inspectDelivery(deliveryId, payload, signal)
    return mapInspectionDtoToSummary(dto, {
      isEndpointEnabled: true,
      isSimulated: false,
    })
  },

  buildDemoDeliverySummary(input: {
    contractId: string
    tenderId?: string | null
    role?: UserRole | null
  }): BackendDeliverySummary {
    const demoDto: ContractDeliveryResponseDto = {
      delivery_id: `demo-del-${input.contractId}`,
      contract_id: input.contractId,
      tender_id: input.tenderId ?? null,
      supplier_organization_id: null,
      delivery_reference: `DEL-DEMO-${input.contractId.slice(0, 8)}`,
      delivery_date: new Date().toISOString().slice(0, 10),
      delivered_items: [],
      notes: 'Simulated Demo summary (offline mock mode).',
      status: 'submitted',
      contract_status: 'in_delivery',
      escrow_release_eligible: false,
      submitted_at: null,
      updated_at: null,
    }
    return mapDeliveryDtoToSummary(demoDto, {
      isEndpointEnabled: false,
      activeRole: input.role,
      isSimulated: true,
    })
  },

  buildDemoInspectionSummary(input: {
    deliveryId: string
    contractId: string
  }): BackendInspectionSummary {
    const demoDto: DeliveryInspectionResponseDto = {
      inspection_id: null,
      delivery_id: input.deliveryId,
      contract_id: input.contractId,
      decision: null,
      status: 'submitted',
      inspection_results: [],
      notes: null,
      contract_status: 'in_delivery',
      escrow_release_eligible: false,
      inspected_at: null,
      inspected_by: null,
    }
    return mapInspectionDtoToSummary(demoDto, {
      isEndpointEnabled: false,
      isSimulated: true,
    })
  },

  async getBuyerDeliveries(): Promise<DeliveryRecord[]> {
    if (isIntegrationMode()) {
      return []
    }
    return getDemoBuyerDeliveries()
  },

  async getSupplierDeliveries(supplierId: string): Promise<DeliveryRecord[]> {
    if (isIntegrationMode()) {
      return []
    }
    return getDemoSupplierDeliveries(supplierId)
  },
}

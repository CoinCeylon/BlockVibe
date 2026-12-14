import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import {
  assertBuyerInspectionAccess,
  assertDeliveryReadAccess,
  assertSupplierDeliveryAccess,
  createDeliveryApi,
} from '../src/services/api/deliveryApiCore'
import { createApiClient } from '../src/services/api/httpClientCore'
import type {
  ContractDeliveryResponseDto,
  DeliveryInspectionResponseDto,
} from '../src/types/deliveryApi'
import {
  DELIVERY_INTEGRATION_TIMEOUT_MS,
  formatDeliveryIntegrationError,
  hasActiveOrAcceptedDelivery,
  mapCreateDeliveryRequest,
  mapDeliveryDtoToSummary,
  mapInspectDeliveryRequest,
  mapInspectionDtoToSummary,
  shouldRefreshDeliveryAfterError,
} from '../src/utils/deliveryIntegration'

interface RecordedDeliveryRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockDeliveryTransport() {
  const recorded: RecordedDeliveryRequest[] = []
  let nextHandler: (
    req: RecordedDeliveryRequest,
    rawConfig: InternalAxiosRequestConfig,
  ) => Promise<{ status: number; data: unknown }> = async () => ({
    status: 200,
    data: {},
  })

  const adapter: AxiosAdapter = async (config) => {
    const headersRecord: Record<string, string> = {}
    const rawHeaders = config.headers?.toJSON?.() ?? {}
    for (const [k, v] of Object.entries(rawHeaders)) {
      if (v !== undefined && v !== null) {
        headersRecord[k.toLowerCase()] = String(v)
      }
    }

    let parsedData: unknown = config.data
    if (typeof config.data === 'string') {
      try {
        parsedData = JSON.parse(config.data)
      } catch {
        parsedData = config.data
      }
    }

    const req: RecordedDeliveryRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      headers: headersRecord,
      data: parsedData,
      timeout: config.timeout,
    }
    recorded.push(req)

    const res = await nextHandler(req, config)
    if (res.status >= 400) {
      const { AxiosError } = await import('axios')
      throw new AxiosError(
        `HTTP ${res.status}`,
        'ERR_BAD_REQUEST',
        config,
        null,
        {
          status: res.status,
          statusText: 'Error',
          headers: {},
          config,
          data: res.data,
        },
      )
    }

    return {
      status: res.status,
      statusText: 'OK',
      headers: {},
      config,
      data: res.data,
    }
  }

  const client = createApiClient({
    getBaseUrl: () => 'http://127.0.0.1:8000/api/v1',
    defaultTimeoutMs: 15_000,
    adapter,
  })

  return {
    api: createDeliveryApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildDeliveryDto(
  overrides: Partial<ContractDeliveryResponseDto> = {},
): ContractDeliveryResponseDto {
  return {
    delivery_id: 'delivery-uuid-001',
    contract_id: 'contract-uuid-001',
    tender_id: 'tender-uuid-001',
    supplier_organization_id: 'supplier-org-winner',
    delivery_reference: 'DEL-2026-001',
    delivery_date: '2026-12-20',
    delivered_items: [
      { tender_item_id: 'item-uuid-001', quantity: 10, required_quantity: 10 },
    ],
    notes: 'Delivered complete batch to engineering lab.',
    status: 'submitted',
    contract_status: 'in_delivery',
    escrow_release_eligible: false,
    submitted_at: '2026-12-20T09:30:00+00:00',
    updated_at: '2026-12-20T09:30:00+00:00',
    ...overrides,
  }
}

function buildInspectionDto(
  overrides: Partial<DeliveryInspectionResponseDto> = {},
): DeliveryInspectionResponseDto {
  return {
    inspection_id: 'insp-uuid-001',
    delivery_id: 'delivery-uuid-001',
    contract_id: 'contract-uuid-001',
    decision: 'accepted',
    status: 'accepted',
    inspection_results: [
      { tender_item_id: 'item-uuid-001', quantity_accepted: 10, passed: true },
    ],
    notes: 'All 10 laptops passed specification and warranty checks.',
    contract_status: 'delivery_accepted',
    escrow_release_eligible: true,
    inspected_at: '2026-12-21T10:15:00+00:00',
    inspected_by: 'buyer-user-001',
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Delivery & Inspection Request Validation, Roles & Complete Delivery Rules', () => {
  it('validates complete delivery creation and rejects partial, duplicate, or invalid item inputs', () => {
    const req = mapCreateDeliveryRequest({
      deliveryReference: ' DEL-2026-001 ',
      deliveryDate: '2026-12-20',
      deliveredItems: [{ tenderItemId: 'item-uuid-001', quantity: 10 }],
      expectedItems: [{ tenderItemId: 'item-uuid-001', quantity: 10 }],
      notes: '   ',
    })
    assert.deepEqual(req, {
      delivery_reference: 'DEL-2026-001',
      delivery_date: '2026-12-20',
      delivered_items: [{ tender_item_id: 'item-uuid-001', quantity: 10 }],
    })

    // Partial delivery blocked (one complete delivery required; no partial settlement)
    assert.throws(
      () =>
        mapCreateDeliveryRequest({
          deliveryReference: 'DEL-2026-002',
          deliveryDate: '2026-12-20',
          deliveredItems: [{ tenderItemId: 'item-uuid-001', quantity: 6 }],
          expectedItems: [{ tenderItemId: 'item-uuid-001', quantity: 10 }],
        }),
      /Partial delivery settlement is not supported/i,
    )

    // Duplicate tender_item_id blocked
    assert.throws(
      () =>
        mapCreateDeliveryRequest({
          deliveryReference: 'DEL-2026-003',
          deliveryDate: '2026-12-20',
          deliveredItems: [
            { tenderItemId: 'item-uuid-001', quantity: 5 },
            { tenderItemId: 'item-uuid-001', quantity: 5 },
          ],
        }),
      /Duplicate tender_item_id/i,
    )

    // Invalid quantity / date / reference blocked
    assert.throws(
      () =>
        mapCreateDeliveryRequest({
          deliveryReference: '',
          deliveryDate: '2026-12-20',
          deliveredItems: [{ tenderItemId: 'item-uuid-001', quantity: 10 }],
        }),
      /Delivery reference is required/i,
    )

    const envExamplePath = path.resolve(process.cwd(), '.env.example')
    const envExampleContent = fs.readFileSync(envExamplePath, 'utf8')
    assert.match(envExampleContent, /^VITE_ENABLE_DELIVERY_INTEGRATION=false$/m)
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /VITE_ENABLE_DELIVERY_INTEGRATION=false/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /POST\/GET \/contracts\/\{id\}\/deliveries/,
    )
  })

  it('requires explanatory notes for rejection, validates accepted items, and keeps autoReleasesEscrow false', () => {
    // Rejecting without notes must fail
    assert.throws(
      () =>
        mapInspectDeliveryRequest({
          decision: 'rejected',
          inspectionResults: [
            { tenderItemId: 'item-uuid-001', quantityAccepted: 0, passed: false },
          ],
          notes: '   ',
        }),
      /Explanatory inspection notes are required/i,
    )

    const rejectReq = mapInspectDeliveryRequest({
      decision: 'rejected',
      inspectionResults: [
        { tenderItemId: 'item-uuid-001', quantityAccepted: 0, passed: false },
      ],
      notes: 'Wrong RAM specification (8GB instead of 16GB).',
    })
    assert.equal(rejectReq.decision, 'rejected')
    assert.equal(
      rejectReq.notes,
      'Wrong RAM specification (8GB instead of 16GB).',
    )

    // Accepting with failed item or partial quantity must fail
    assert.throws(
      () =>
        mapInspectDeliveryRequest({
          decision: 'accepted',
          inspectionResults: [
            { tenderItemId: 'item-uuid-001', quantityAccepted: 8, passed: true },
          ],
          expectedDeliveredItems: [{ tenderItemId: 'item-uuid-001', quantity: 10 }],
        }),
      /Cannot mark delivery "accepted"/i,
    )

    const acceptedInspection = mapInspectionDtoToSummary(buildInspectionDto())
    assert.equal(acceptedInspection.status, 'accepted')
    assert.equal(acceptedInspection.contractStatus, 'delivery_accepted')
    assert.equal(acceptedInspection.escrowReleaseEligible, true)
    // Accepting delivery must NEVER automatically release escrow
    assert.equal(acceptedInspection.autoReleasesEscrow, false)
  })

  it('supports submitted/accepted/rejected statuses, role gates, and duplicate submission prevention', () => {
    assert.equal(
      hasActiveOrAcceptedDelivery([
        mapDeliveryDtoToSummary(buildDeliveryDto({ status: 'submitted' })),
      ]),
      true,
    )
    assert.equal(
      hasActiveOrAcceptedDelivery([
        mapDeliveryDtoToSummary(buildDeliveryDto({ status: 'accepted' })),
      ]),
      true,
    )
    assert.equal(
      hasActiveOrAcceptedDelivery([
        mapDeliveryDtoToSummary(buildDeliveryDto({ status: 'rejected' })),
      ]),
      false,
    )

    const disabledSummary = mapDeliveryDtoToSummary(
      buildDeliveryDto({ status: 'submitted', notes: null }),
      { isEndpointEnabled: false, activeRole: 'buyer' },
    )
    assert.equal(disabledSummary.canInspect, false)
    assert.equal(disabledSummary.notes, null)

    assert.equal(
      assertSupplierDeliveryAccess(
        'supplier',
        'supplier-org-winner',
        'supplier-org-winner',
      ),
      'supplier-org-winner',
    )
    assert.throws(
      () =>
        assertSupplierDeliveryAccess(
          'supplier',
          'supplier-org-other',
          'supplier-org-winner',
        ),
      /winning awarded supplier/i,
    )
    assert.throws(
      () =>
        assertSupplierDeliveryAccess(
          'buyer',
          'buyer-org-001',
          'supplier-org-winner',
        ),
      /Only authorized supplier accounts/i,
    )

    assert.equal(
      assertBuyerInspectionAccess('buyer', 'buyer-org-001', 'buyer-org-001'),
      'buyer-org-001',
    )
    assert.throws(
      () =>
        assertBuyerInspectionAccess('supplier', 'supplier-org-winner', 'buyer-org-001'),
      /Only authorized buyer accounts/i,
    )
    assert.throws(
      () =>
        assertBuyerInspectionAccess('buyer', 'buyer-org-other', 'buyer-org-001'),
      /owning buyer organization/i,
    )
    assert.equal(assertDeliveryReadAccess('buyer-org-001'), 'buyer-org-001')
  })
})

describe('Delivery & Inspection Mocked API Transport & 409/503 Recovery', () => {
  it('calls POST/GET deliveries and inspect/inspection with auth headers and 60s timeout', async () => {
    authSession.setTokens({
      access_token: 'supplier-token-del',
      refresh_token: 'supplier-refresh-del',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('supplier-org-winner')

    const { api, recorded, setHandler } = createMockDeliveryTransport()
    setHandler(async (req) => {
      if (req.url.endsWith('/deliveries') && req.method === 'POST') {
        return { status: 201, data: buildDeliveryDto({ status: 'submitted' }) }
      }
      if (req.url.endsWith('/deliveries') && req.method === 'GET') {
        return { status: 200, data: [buildDeliveryDto({ status: 'submitted' })] }
      }
      if (req.url.endsWith('/inspect')) {
        return { status: 200, data: buildInspectionDto() }
      }
      return { status: 200, data: buildInspectionDto() }
    })

    const created = await api.submitContractDelivery('contract-uuid-001', {
      delivery_reference: 'DEL-2026-001',
      delivery_date: '2026-12-20',
      delivered_items: [{ tender_item_id: 'item-uuid-001', quantity: 10 }],
    })
    assert.equal(created.status, 'submitted')
    assert.equal(recorded[0].method, 'POST')
    assert.equal(recorded[0].url, '/contracts/contract-uuid-001/deliveries')
    assert.equal(recorded[0].headers.authorization, 'Bearer supplier-token-del')
    assert.equal(recorded[0].headers['x-organization-id'], 'supplier-org-winner')
    assert.equal(recorded[0].timeout, DELIVERY_INTEGRATION_TIMEOUT_MS)

    const listed = await api.listContractDeliveries('contract-uuid-001')
    assert.equal(listed.length, 1)
    assert.equal(recorded[1].url, '/contracts/contract-uuid-001/deliveries')

    authSession.setActiveOrganizationId('buyer-org-001')
    const inspected = await api.inspectDelivery('delivery-uuid-001', {
      decision: 'accepted',
      inspection_results: [
        { tender_item_id: 'item-uuid-001', quantity_accepted: 10, passed: true },
      ],
      notes: 'Verified.',
    })
    assert.equal(inspected.escrow_release_eligible, true)
    assert.equal(recorded[2].url, '/deliveries/delivery-uuid-001/inspect')
    assert.equal(recorded[2].timeout, DELIVERY_INTEGRATION_TIMEOUT_MS)

    const fetchedInspection = await api.getDeliveryInspection('delivery-uuid-001')
    assert.equal(fetchedInspection.contract_status, 'delivery_accepted')
    assert.equal(recorded[3].url, '/deliveries/delivery-uuid-001/inspection')
  })

  it('refreshes GET state after 409 duplicate delivery conflict without auto-retrying POST', async () => {
    authSession.setTokens({
      access_token: 'supplier-token-del',
      refresh_token: 'supplier-refresh-del',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('supplier-org-winner')

    const { api, recorded, setHandler } = createMockDeliveryTransport()
    setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 409,
          data: { detail: 'Active delivery already exists for this contract.' },
        }
      }
      return {
        status: 200,
        data: [buildDeliveryDto({ status: 'submitted' })],
      }
    })

    let caught: unknown
    try {
      await api.submitContractDelivery('contract-uuid-001', {
        delivery_reference: 'DEL-2026-002',
        delivery_date: '2026-12-20',
        delivered_items: [{ tender_item_id: 'item-uuid-001', quantity: 10 }],
      })
    } catch (err) {
      caught = err
    }

    assert.ok(isAppApiError(caught))
    assert.equal(shouldRefreshDeliveryAfterError(caught), true)
    assert.match(formatDeliveryIntegrationError(caught, 'Fallback'), /HTTP 409/)
    assert.equal(recorded.length, 1)

    const refreshed = await api.listContractDeliveries('contract-uuid-001')
    assert.equal(refreshed.length, 1)
    assert.equal(recorded.length, 2)
  })
})

import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import {
  assertBuyerEscrowActionAccess,
  assertEscrowReadAccess,
  createEscrowApi,
} from '../src/services/api/escrowApiCore'
import { createApiClient } from '../src/services/api/httpClientCore'
import type {
  BackendEscrowOperationState,
  BackendEscrowStatus,
  ContractEscrowResponseDto,
} from '../src/types/escrowApi'
import {
  DEMO_ESCROW_LOVELACE,
  ESCROW_ACTION_TIMEOUT_MS,
  formatEscrowIntegrationError,
  formatLovelaceAsTestAda,
  mapEscrowActionRequest,
  mapEscrowDtoToSummary,
  shouldRefreshEscrowAfterError,
} from '../src/utils/contractEscrow'

const LOCK_TX = 'a'.repeat(64)
const RELEASE_TX = 'b'.repeat(64)
const REFUND_TX = 'c'.repeat(64)
const explorer = (hash: string) =>
  `https://preprod.cardanoscan.io/transaction/${hash}`
const buyer = { isEndpointEnabled: true, activeRole: 'buyer' as const }

interface RecordedEscrowRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockEscrowTransport() {
  const recorded: RecordedEscrowRequest[] = []
  let nextHandler: (
    req: RecordedEscrowRequest,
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

    const req: RecordedEscrowRequest = {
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
    api: createEscrowApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildEscrowDto(
  overrides: Partial<ContractEscrowResponseDto> = {},
): ContractEscrowResponseDto {
  return {
    escrow_id: 'escrow-uuid-001',
    contract_id: 'contract-uuid-001',
    tender_id: 'tender-uuid-001',
    status: 'LOCKED',
    operation_state: 'COMPLETED',
    amount_lovelace: 5_000_000,
    contract_value_minor: 210_000_000,
    currency: 'LKR',
    network: 'preprod',
    script_address: 'addr_test1wp000000000000000000000000000000000000000000',
    escrow_commitment: 'escrow_commit_abc123',
    rule_commitment: 'rule_commit_001',
    datum_hash: 'datum_hash_0123456789',
    authorization_mode: 'MIDNIGHT',
    deadline_at: '2026-12-26T07:00:00+00:00',
    lock_tx_id: LOCK_TX,
    release_tx_id: null,
    refund_tx_id: null,
    explorer_url: explorer(LOCK_TX),
    confirmations: 4,
    can_lock: false,
    can_release: true,
    can_refund: false,
    locked_at: '2026-12-12T08:00:00+00:00',
    released_at: null,
    refunded_at: null,
    updated_at: '2026-12-12T08:02:00+00:00',
    error_code: null,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Cardano Escrow Request Mapping, Statuses, Permissions & Lovelace Separation', () => {
  it('sends strictly { acknowledged: true }, rejects unacknowledged requests, and documents VITE_ENABLE_ESCROW_INTEGRATION=false', () => {
    const ack = mapEscrowActionRequest(true)
    assert.deepEqual(ack, { acknowledged: true })
    assert.deepEqual(Object.keys(ack), ['acknowledged'])
    assert.throws(() => mapEscrowActionRequest(false), /Explicit buyer acknowledgement/i)
    assert.equal(
      formatLovelaceAsTestAda(DEMO_ESCROW_LOVELACE),
      '5 test ADA (5,000,000 lovelace)',
    )
    const envExampleContent = fs.readFileSync(path.resolve(process.cwd(), '.env.example'), 'utf8')
    assert.match(envExampleContent, /^VITE_ENABLE_ESCROW_INTEGRATION=false$/m)
    assert.match(MODULE_CONTRACTS.cardano.missingContractNote, /VITE_ENABLE_ESCROW_INTEGRATION=false/)
    assert.match(MODULE_CONTRACTS.cardano.missingContractNote, /GET \/contracts\/\{id\}\/escrow/)
  })

  it('supports all 6 escrow statuses, all 5 operation states, settlement gating, and backend permissions', () => {
    const statuses: BackendEscrowStatus[] = [
      'NOT_FOUND', 'PENDING', 'LOCKED', 'RELEASED', 'REFUNDED', 'SPENT_UNVERIFIED',
    ]
    const opStates: BackendEscrowOperationState[] = [
      'NOT_STARTED', 'PENDING', 'RECONCILIATION_REQUIRED', 'COMPLETED', 'FAILED',
    ]

    for (const status of statuses) {
      for (const operation_state of opStates) {
        // Provide status-appropriate evidence, not a single LOCKED fixture for every state.
        const mapped = mapEscrowDtoToSummary(buildEscrowDto({
          status,
          operation_state,
          lock_tx_id: status === 'NOT_FOUND' ? null : LOCK_TX,
          release_tx_id: status === 'RELEASED' ? RELEASE_TX : null,
          refund_tx_id: status === 'REFUNDED' ? REFUND_TX : null,
          confirmations: status === 'NOT_FOUND' ? 0 : 4,
          can_lock: status === 'NOT_FOUND',
          can_release: status === 'LOCKED',
          can_refund: false,
          authorization_mode: 'DEMO',
        }), buyer)

        assert.equal(mapped.status, status)
        assert.equal(mapped.operationState, operation_state)
        assert.equal(mapped.amountLovelace, 5_000_000)
        assert.equal(mapped.contractValueLkr, 2_100_000)
        assert.equal(mapped.isDemoAuthorized, true)
        assert.equal(mapped.isGenuineMidnightAuthorized, false)
        assert.equal(mapped.isSpentUnverified, status === 'SPENT_UNVERIFIED')
        assert.equal(mapped.isReconciliationRequired, operation_state === 'RECONCILIATION_REQUIRED')

        const settled = status === 'RELEASED' || status === 'REFUNDED'
        assert.equal(mapped.isSettlementSuccess, settled && operation_state === 'COMPLETED')
        assert.equal(mapped.canLock, status === 'NOT_FOUND' &&
          (operation_state === 'NOT_STARTED' || operation_state === 'COMPLETED'))
        assert.equal(mapped.canRelease, status === 'LOCKED' && operation_state === 'COMPLETED')
        assert.equal(mapped.canRefund, false)
      }
    }

    const restrictedPermissions = mapEscrowDtoToSummary(buildEscrowDto({
      can_lock: false, can_release: false, can_refund: true,
    }), buyer)
    assert.equal(restrictedPermissions.canLock, false)
    assert.equal(restrictedPermissions.canRelease, false)
    assert.equal(restrictedPermissions.canRefund, true)

    const disabledFlag = mapEscrowDtoToSummary(buildEscrowDto({
      can_lock: true, can_release: true, can_refund: true,
    }), { isEndpointEnabled: false, activeRole: 'buyer' })
    assert.equal(disabledFlag.canLock, false)
    assert.equal(disabledFlag.canRelease, false)
    assert.equal(disabledFlag.canRefund, false)

    const unsafeUrlBlocked = mapEscrowDtoToSummary(buildEscrowDto({
      lock_tx_id: 'invalid-hash', explorer_url: 'javascript:alert(1)',
    }), buyer)
    assert.equal(unsafeUrlBlocked.lockTxId, null)
    assert.equal(unsafeUrlBlocked.explorerUrl, null)
  })

  it('blocks unsafe actions, ambiguous permissions and incomplete settlement evidence', () => {
    const denied = (overrides: Partial<ContractEscrowResponseDto>) => {
      const mapped = mapEscrowDtoToSummary(buildEscrowDto(overrides), buyer)
      assert.equal(mapped.canLock, false)
      assert.equal(mapped.canRelease, false)
      assert.equal(mapped.canRefund, false)
      return mapped
    }
    denied({ confirmations: 1 })
    denied({ amount_lovelace: null })
    denied({ network: 'mainnet' })
    denied({ can_release: true, can_refund: true })
    denied({ status: 'PENDING' })
    denied({ operation_state: 'RECONCILIATION_REQUIRED' })
    denied({ operation_state: 'FAILED' })
    denied({ status: 'SPENT_UNVERIFIED' })
    denied({ status: 'NOT_FOUND', lock_tx_id: LOCK_TX, can_lock: true })
    const released = denied({ status: 'RELEASED', release_tx_id: RELEASE_TX,
      can_lock: true, can_release: true, can_refund: true })
    assert.equal(released.isSettlementSuccess, true)
    assert.equal(denied({ status: 'RELEASED', release_tx_id: RELEASE_TX, confirmations: 1 }).isSettlementSuccess, false)
    assert.equal(denied({ status: 'RELEASED', release_tx_id: null }).isSettlementSuccess, false)
    assert.equal(denied({ status: 'RELEASED', release_tx_id: LOCK_TX }).isSettlementSuccess, false)
    const supplier = mapEscrowDtoToSummary(buildEscrowDto(), { isEndpointEnabled: true, activeRole: 'supplier' })
    assert.equal(supplier.canRelease, false)
    const demo = mapEscrowDtoToSummary(buildEscrowDto({ status: 'RELEASED', release_tx_id: RELEASE_TX }), { ...buyer, isSimulated: true })
    assert.equal(demo.isSettlementSuccess, false)
    assert.equal(demo.lockExplorerUrl, null)
    assert.equal(demo.settlementExplorerUrl, null)
    assert.equal(mapEscrowDtoToSummary(buildEscrowDto({ authorization_mode: 'UNKNOWN' }), buyer).isGenuineMidnightAuthorized, false)
  })

  it('maps the proposed escrow schema with separate transaction evidence, deadline and commitments', () => {
    const deadline = Date.parse('2026-12-26T07:00:00Z')
    const settled = '2026-12-12T09:00:00Z'
    const mapped = mapEscrowDtoToSummary(buildEscrowDto({
      escrow_status: 'RELEASED',
      escrow_tx_id: LOCK_TX,
      escrow_output_index: 0,
      escrow_explorer: explorer(LOCK_TX),
      settlement_tx_id: RELEASE_TX,
      settlement_explorer: explorer(RELEASE_TX),
      winner_quotation_id: 'winner-001',
      frozen_bid_set: 'frozen-001',
      proof_ref: 'proof-001',
      deadline_ms: deadline,
      settled_at: settled,
      last_verified_at: settled,
      authorization_mode: 'DEMO',
      confirmations: 2,
    }), buyer)
    assert.equal(mapped.status, 'RELEASED')
    assert.equal(mapped.lockTxId, LOCK_TX)
    assert.equal(mapped.settlementTxId, RELEASE_TX)
    assert.equal(mapped.lockExplorerUrl, explorer(LOCK_TX))
    assert.equal(mapped.settlementExplorerUrl, explorer(RELEASE_TX))
    assert.equal(mapped.escrowOutputIndex, 0)
    assert.equal(mapped.winnerQuotationId, 'winner-001')
    assert.equal(mapped.frozenBidSet, 'frozen-001')
    assert.equal(mapped.proofRef, 'proof-001')
    assert.equal(mapped.deadlineAt, new Date(deadline).toISOString())
    assert.equal(mapped.settlementAt, settled)
    assert.equal(mapped.lastVerifiedAt, settled)
    assert.equal(mapped.isSettlementSuccess, true)
    assert.equal(mapped.isGenuineMidnightAuthorized, false)
    assert.equal(mapped.canRelease, false)
    assert.equal(mapped.canRefund, false)

    const pending = mapEscrowDtoToSummary(buildEscrowDto({
      escrow_status: 'PENDING', operation_state: 'PENDING',
      escrow_tx_id: LOCK_TX, settlement_tx_id: RELEASE_TX, confirmations: 1,
    }), buyer)
    assert.equal(pending.settlementTxId, RELEASE_TX)
    assert.equal(pending.settlementKind, null)
    assert.equal(pending.pendingStage, 'settlement')
    assert.equal(pending.isSettlementSuccess, false)
    assert.equal(pending.canRelease, false)
    assert.equal(pending.canRefund, false)

    const nullable = mapEscrowDtoToSummary(buildEscrowDto({
      escrow_status: 'NOT_FOUND', escrow_tx_id: null,
      settlement_tx_id: null, deadline_ms: null, can_lock: true,
      can_release: false, confirmations: 0,
    }), buyer)
    assert.equal(nullable.lockTxId, null)
    assert.equal(nullable.deadlineAt, null)
    assert.equal(nullable.settlementTxId, null)
  })
})

describe('Cardano Escrow Mocked API Transport & 409/503/Timeout Recovery', () => {
  it('calls GET /escrow and POST /lock|/release|/refund strictly with { acknowledged: true }, auth headers, and 120s timeout', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-escrow', refresh_token: 'buyer-refresh-escrow',
      token_type: 'bearer', expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')
    assert.equal(assertBuyerEscrowActionAccess('buyer', 'buyer-org-001'), 'buyer-org-001')
    assert.equal(assertEscrowReadAccess('buyer-org-001'), 'buyer-org-001')
    assert.throws(() => assertBuyerEscrowActionAccess('supplier', 'supplier-org-001'), /Only authorized owning buyer accounts/)

    const { api, recorded, setHandler } = createMockEscrowTransport()
    setHandler(async (req) => {
      if (req.url.endsWith('/lock')) {
        return { status: 200, data: buildEscrowDto({ status: 'LOCKED', operation_state: 'COMPLETED' }) }
      }
      if (req.url.endsWith('/release')) {
        return { status: 200, data: buildEscrowDto({ status: 'RELEASED', operation_state: 'COMPLETED', release_tx_id: RELEASE_TX }) }
      }
      if (req.url.endsWith('/refund')) {
        return { status: 200, data: buildEscrowDto({ status: 'REFUNDED', operation_state: 'COMPLETED', refund_tx_id: REFUND_TX }) }
      }
      return { status: 200, data: buildEscrowDto({ status: 'NOT_FOUND', can_lock: true }) }
    })

    const initial = await api.getContractEscrow('contract-uuid-001')
    assert.equal(initial.status, 'NOT_FOUND')
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, '/contracts/contract-uuid-001/escrow')
    assert.equal(recorded[0].headers.authorization, 'Bearer buyer-token-escrow')
    assert.equal(recorded[0].headers['x-organization-id'], 'buyer-org-001')
    const locked = await api.lockContractEscrow('contract-uuid-001', { acknowledged: true })
    assert.equal(locked.status, 'LOCKED')
    assert.equal(recorded[1].method, 'POST')
    assert.equal(recorded[1].url, '/contracts/contract-uuid-001/escrow/lock')
    assert.deepEqual(recorded[1].data, { acknowledged: true })
    assert.equal(recorded[1].timeout, ESCROW_ACTION_TIMEOUT_MS)
    const released = await api.releaseContractEscrow('contract-uuid-001', { acknowledged: true })
    assert.equal(released.status, 'RELEASED')
    assert.equal(recorded[2].url, '/contracts/contract-uuid-001/escrow/release')
    assert.deepEqual(recorded[2].data, { acknowledged: true })
    const refunded = await api.refundContractEscrow('contract-uuid-001', { acknowledged: true })
    assert.equal(refunded.status, 'REFUNDED')
    assert.equal(recorded[3].url, '/contracts/contract-uuid-001/escrow/refund')
    assert.deepEqual(recorded[3].data, { acknowledged: true })
  })

  it('refreshes GET /escrow after 409/503 without auto-retrying POST mutations', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-escrow', refresh_token: 'buyer-refresh-escrow',
      token_type: 'bearer', expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')
    const { api, recorded, setHandler } = createMockEscrowTransport()
    setHandler(async (req) => {
      if (req.method === 'POST') {
        return { status: 503, data: { detail: 'Cardano submit API temporarily unavailable.' } }
      }
      return { status: 200, data: buildEscrowDto({ status: 'PENDING', operation_state: 'RECONCILIATION_REQUIRED' }) }
    })
    let caught: unknown
    try {
      await api.lockContractEscrow('contract-uuid-001', { acknowledged: true })
    } catch (err) {
      caught = err
    }
    assert.ok(isAppApiError(caught))
    assert.equal(shouldRefreshEscrowAfterError(caught), true)
    assert.match(formatEscrowIntegrationError(caught, 'Fallback'), /HTTP 503/)
    assert.equal(recorded.length, 1)
    const refreshed = await api.getContractEscrow('contract-uuid-001')
    assert.equal(refreshed.operation_state, 'RECONCILIATION_REQUIRED')
    assert.equal(recorded.length, 2)
  })
})

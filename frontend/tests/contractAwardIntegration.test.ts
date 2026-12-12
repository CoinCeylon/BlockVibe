import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import {
  assertBuyerAwardAccess,
  assertContractReadAccess,
  createContractApi,
} from '../src/services/api/contractApiCore'
import { createApiClient } from '../src/services/api/httpClientCore'
import type { BackendContractStatus, ContractResponseDto } from '../src/types/contractApi'
import type { BackendEvaluationStateSummary } from '../src/types/evaluation'
import type { TenderMidnightVerificationSummary } from '../src/types/verification'
import {
  CONTRACT_AWARD_REQUEST_TIMEOUT_MS,
  DEMO_ESCROW_AMOUNT_ADA,
  DEMO_ESCROW_NETWORK_LABEL,
  evaluateContractAwardReadiness,
  formatContractAwardError,
  mapAwardTenderRequest,
  mapContractDtoToSummary,
  shouldRefreshContractAfterError,
} from '../src/utils/contractAward'

interface RecordedContractRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockContractTransport() {
  const recorded: RecordedContractRequest[] = []
  let nextHandler: (
    req: RecordedContractRequest,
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

    const req: RecordedContractRequest = {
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
    api: createContractApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildEvaluationSummary(
  overrides: Partial<BackendEvaluationStateSummary> = {},
): BackendEvaluationStateSummary {
  return {
    evaluationId: 'eval-uuid-001',
    tenderId: 'tender-uuid-001',
    status: 'COMPLETED',
    ruleCommitment: 'rule_commit_001',
    frozenBidSet: 'frozen_set_xyz789',
    evaluationMethod: 'lowest_price_eligible',
    algorithmVersion: 'draft-1',
    winnerQuotationId: 'quot-winner-001',
    winnerSupplierOrganizationId: 'supplier-org-001',
    evaluatedAt: '2026-12-12T06:00:00+00:00',
    results: [],
    hasEligibleWinner: true,
    canEvaluate: false,
    canAward: false,
    evaluationBlockReason: null,
    midnightVerificationStatus: 'Not Verified (Pending Midnight)',
    isSimulated: false,
    ...overrides,
  }
}

function buildVerificationSummary(
  overrides: Partial<TenderMidnightVerificationSummary> = {},
): TenderMidnightVerificationSummary {
  return {
    verificationId: 'ver-uuid-001',
    evaluationId: 'eval-uuid-001',
    tenderId: 'tender-uuid-001',
    status: 'VERIFIED',
    verificationSource: 'MIDNIGHT',
    isDemoAuthorized: false,
    isGeneratedOnly: false,
    isVerified: true,
    isGenuineMidnightVerified: true,
    proofRef: 'midnight_proof_ref_001',
    ruleCommitment: 'rule_commit_001',
    frozenBidSet: 'frozen_set_xyz789',
    eligibilityAttestationDigest: 'elig_digest_001',
    winnerQuotationId: 'quot-winner-001',
    selectionStatus: 'WINNER_SELECTED',
    rawSelectionStatus: 'WINNER_SELECTED',
    bidCount: 3,
    circuitVersion: 'compact-v1',
    network: 'midnight-testnet',
    midnightTxId: 'midnight_tx_0123456789abcdef',
    generatedAt: '2026-12-12T06:10:00+00:00',
    verifiedAt: '2026-12-12T06:12:00+00:00',
    errorCode: null,
    hasCommitmentMismatch: false,
    commitmentMismatchReason: null,
    isEndpointEnabled: true,
    canVerify: false,
    canAward: false,
    canInitializeEscrow: false,
    verificationBlockReason: null,
    isSimulated: false,
    statusSummaryLabel: 'Verified (Genuine Midnight ZK)',
    ...overrides,
  }
}

function buildContractDto(
  overrides: Partial<ContractResponseDto> = {},
): ContractResponseDto {
  return {
    contract_id: 'contract-uuid-001',
    reference: 'CTR-FT-2026-001',
    tender_id: 'tender-uuid-001',
    evaluation_id: 'eval-uuid-001',
    quotation_id: 'quot-winner-001',
    buyer_organization_id: 'buyer-org-001',
    supplier_organization_id: 'supplier-org-001',
    contract_value_minor: 210_000_000,
    currency: 'LKR',
    terms: 'Delivery within 14 days with 24-month warranty.',
    authorization_mode: 'MIDNIGHT',
    awarded_at: '2026-12-12T07:00:00+00:00',
    delivery_due_at: '2026-12-26T07:00:00+00:00',
    status: 'awarded',
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Contract Award Request Mapping, Statuses & Verification Prerequisites', () => {
  it('maps { expected_evaluation_id, expected_winner_quotation_id, terms? } and documents VITE_ENABLE_CONTRACT_AWARD=false', () => {
    assert.deepEqual(
      mapAwardTenderRequest({
        expectedEvaluationId: ' eval-uuid-001 ',
        expectedWinnerQuotationId: ' quot-winner-001 ',
        terms: '  Net 30 delivery acceptance  ',
      }),
      {
        expected_evaluation_id: 'eval-uuid-001',
        expected_winner_quotation_id: 'quot-winner-001',
        terms: 'Net 30 delivery acceptance',
      },
    )

    assert.deepEqual(
      mapAwardTenderRequest({
        expectedEvaluationId: 'eval-uuid-001',
        expectedWinnerQuotationId: 'quot-winner-001',
        terms: '   ',
      }),
      {
        expected_evaluation_id: 'eval-uuid-001',
        expected_winner_quotation_id: 'quot-winner-001',
      },
    )

    assert.throws(
      () =>
        mapAwardTenderRequest({
          expectedEvaluationId: '',
          expectedWinnerQuotationId: 'quot-winner-001',
        }),
      /expected_evaluation_id/i,
    )
    assert.throws(
      () =>
        mapAwardTenderRequest({
          expectedEvaluationId: 'eval-uuid-001',
          expectedWinnerQuotationId: null,
        }),
      /expected_winner_quotation_id/i,
    )

    const envExamplePath = path.resolve(process.cwd(), '.env.example')
    const envExampleContent = fs.readFileSync(envExamplePath, 'utf8')
    assert.match(envExampleContent, /^VITE_ENABLE_CONTRACT_AWARD=false$/m)
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /VITE_ENABLE_CONTRACT_AWARD=false/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /POST \/tenders\/\{id\}\/award/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /GET \/contracts\/\{id\}/,
    )
  })

  it('handles all 6 contract statuses, nullable terms/delivery_due_at, and LKR vs 5 ADA demo escrow separation', () => {
    const statuses: BackendContractStatus[] = [
      'awarded',
      'in_delivery',
      'delivery_accepted',
      'completed',
      'cancelled',
      'disputed',
    ]

    for (const status of statuses) {
      const mapped = mapContractDtoToSummary(
        buildContractDto({
          status,
          terms: status === 'cancelled' ? null : 'Standard terms',
          delivery_due_at: status === 'cancelled' ? null : '2026-12-26T07:00:00+00:00',
          authorization_mode: status === 'disputed' ? 'DEMO' : 'MIDNIGHT',
        }),
      )

      assert.equal(mapped.status, status)
      assert.equal(mapped.contractValueMinor, 210_000_000)
      assert.equal(mapped.contractValueLkr, 2_100_000)
      assert.equal(mapped.currency, 'LKR')
      assert.equal(mapped.demoEscrowAmountAda, DEMO_ESCROW_AMOUNT_ADA)
      assert.equal(mapped.demoEscrowNetworkLabel, DEMO_ESCROW_NETWORK_LABEL)
      if (status === 'cancelled') {
        assert.equal(mapped.terms, null)
        assert.equal(mapped.deliveryDueAt, null)
      }
      if (status === 'disputed') {
        assert.equal(mapped.isDemoAuthorized, true)
        assert.equal(mapped.isGenuineMidnightAuthorized, false)
      }
    }
  })

  it('enforces owning buyer, disabled flag, verification/DEMO prerequisites, no manual winner override, and duplicate prevention', () => {
    const evaluation = buildEvaluationSummary()
    const genuineVer = buildVerificationSummary()
    const demoVer = buildVerificationSummary({
      verificationSource: 'DEMO',
      isDemoAuthorized: true,
      isGenuineMidnightVerified: false,
      statusSummaryLabel: 'DEMO Authorized (Not Genuine Midnight Proof)',
    })

    const flagOff = evaluateContractAwardReadiness({
      isEndpointEnabled: false,
      activeRole: 'buyer',
      evaluation,
      verification: genuineVer,
      existingContract: null,
    })
    assert.equal(flagOff.canAward, false)
    assert.match(flagOff.blockReason ?? '', /VITE_ENABLE_CONTRACT_AWARD=false/)

    const wrongRole = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'supplier',
      evaluation,
      verification: genuineVer,
      existingContract: null,
    })
    assert.equal(wrongRole.canAward, false)

    const generatedOnly = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation,
      verification: buildVerificationSummary({
        status: 'GENERATED',
        isGeneratedOnly: true,
        isVerified: false,
        isGenuineMidnightVerified: false,
      }),
      existingContract: null,
    })
    assert.equal(generatedOnly.canAward, false)
    assert.match(generatedOnly.blockReason ?? '', /GENERATED/)

    const winnerMismatch = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation,
      verification: buildVerificationSummary({
        winnerQuotationId: 'quot-other-manual-999',
      }),
      existingContract: null,
    })
    assert.equal(winnerMismatch.canAward, false)
    assert.match(
      winnerMismatch.blockReason ?? '',
      /Manual winner replacement is prohibited/i,
    )

    const duplicateBlocked = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation,
      verification: genuineVer,
      existingContract: mapContractDtoToSummary(buildContractDto()),
    })
    assert.equal(duplicateBlocked.canAward, false)
    assert.equal(duplicateBlocked.alreadyAwarded, true)

    const allowedDemo = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation,
      verification: demoVer,
      existingContract: null,
    })
    assert.equal(allowedDemo.canAward, true)
    assert.equal(allowedDemo.isDemoAuthorizationOnly, true)
    assert.equal(allowedDemo.expectedWinnerQuotationId, 'quot-winner-001')

    const allowedGenuine = evaluateContractAwardReadiness({
      isEndpointEnabled: true,
      activeRole: 'buyer',
      evaluation,
      verification: genuineVer,
      existingContract: null,
    })
    assert.equal(allowedGenuine.canAward, true)
    assert.equal(allowedGenuine.isDemoAuthorizationOnly, false)
    assert.equal(allowedGenuine.expectedEvaluationId, 'eval-uuid-001')
  })
})

describe('Contract Award Mocked API Transport & Error Handling', () => {
  it('calls POST /award, GET /tenders/{id}/contract, and GET /contracts/{id} with auth headers and 120s POST timeout', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-award',
      refresh_token: 'buyer-refresh-award',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')

    assert.equal(assertBuyerAwardAccess('buyer', 'buyer-org-001'), 'buyer-org-001')
    assert.equal(assertContractReadAccess('buyer-org-001'), 'buyer-org-001')
    assert.throws(
      () => assertBuyerAwardAccess('supplier', 'supplier-org-001'),
      /Only authorized owning buyer accounts/,
    )

    const { api, recorded, setHandler } = createMockContractTransport()
    setHandler(async () => ({
      status: 200,
      data: buildContractDto({ status: 'in_delivery', terms: null }),
    }))

    const awarded = await api.awardTender('tender-uuid-001', {
      expected_evaluation_id: 'eval-uuid-001',
      expected_winner_quotation_id: 'quot-winner-001',
    })
    assert.equal(awarded.contract_id, 'contract-uuid-001')
    assert.equal(recorded[0].method, 'POST')
    assert.equal(recorded[0].url, '/tenders/tender-uuid-001/award')
    assert.equal(recorded[0].headers.authorization, 'Bearer buyer-token-award')
    assert.equal(recorded[0].headers['x-organization-id'], 'buyer-org-001')
    assert.equal(recorded[0].timeout, CONTRACT_AWARD_REQUEST_TIMEOUT_MS)

    const byTender = await api.getTenderContract('tender-uuid-001')
    assert.equal(byTender.status, 'in_delivery')
    assert.equal(recorded[1].method, 'GET')
    assert.equal(recorded[1].url, '/tenders/tender-uuid-001/contract')

    const byContractId = await api.getContractById('contract-uuid-001')
    assert.equal(byContractId.terms, null)
    assert.equal(recorded[2].method, 'GET')
    assert.equal(recorded[2].url, '/contracts/contract-uuid-001')
  })

  it('refreshes GET /tenders/{id}/contract after 409/503 without auto-retrying POST /award', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-award',
      refresh_token: 'buyer-refresh-award',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')

    const { api, recorded, setHandler } = createMockContractTransport()
    setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 409,
          data: { detail: 'Tender already awarded or prerequisite mismatch.' },
        }
      }
      return {
        status: 200,
        data: buildContractDto({ status: 'awarded' }),
      }
    })

    let caught: unknown
    try {
      await api.awardTender('tender-uuid-001', {
        expected_evaluation_id: 'eval-uuid-001',
        expected_winner_quotation_id: 'quot-winner-001',
      })
    } catch (err) {
      caught = err
    }

    assert.ok(isAppApiError(caught))
    assert.equal(shouldRefreshContractAfterError(caught), true)
    assert.match(formatContractAwardError(caught, 'Fallback'), /HTTP 409/)
    assert.equal(recorded.length, 1)

    const refreshed = await api.getTenderContract('tender-uuid-001')
    assert.equal(refreshed.status, 'awarded')
    assert.equal(recorded.length, 2)
  })
})

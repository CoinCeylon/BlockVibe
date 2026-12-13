import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import {
  assertBuyerEvaluationAccess,
  createEvaluationApi,
} from '../src/services/api/evaluationApiCore'
import { createApiClient } from '../src/services/api/httpClientCore'
import type { TenderEvaluationResponseDto } from '../src/types/evaluationApi'
import {
  EVALUATION_REQUEST_TIMEOUT_MS,
  formatDisqualificationReason,
  mapBackendEvaluationToTenderResult,
  mapEvaluateTenderRequest,
  mapEvaluationDtoToSummary,
  shouldRefreshEvaluationAfterError,
} from '../src/utils/backendEvaluation'

const FT001 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-001')!
const VALID_FROZEN_SET = 'a'.repeat(64)
const DIFFERENT_FROZEN_SET = 'b'.repeat(64)

interface RecordedEvalRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockEvaluationTransport() {
  const recorded: RecordedEvalRequest[] = []
  let nextHandler: (
    req: RecordedEvalRequest,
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

    const req: RecordedEvalRequest = {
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
    api: createEvaluationApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildEvaluationDto(
  overrides: Partial<TenderEvaluationResponseDto> = {},
): TenderEvaluationResponseDto {
  return {
    evaluation_id: 'eval-uuid-001',
    tender_id: 'tender-uuid-001',
    status: 'COMPLETED',
    rule_commitment: 'c'.repeat(64),
    frozen_bid_set: VALID_FROZEN_SET,
    evaluation_method: 'lowest_price_eligible',
    algorithm_version: 'draft-1',
    winner_quotation_id: 'quot-b',
    winner_supplier_organization_id: 'org-supplier-b',
    evaluated_at: '2026-12-12T06:00:00+00:00',
    results: [
      {
        quotation_id: 'quot-c',
        supplier_organization_id: 'org-supplier-c',
        total_price_minor: 210_000_000,
        submission_sequence: 5,
        is_eligible: true,
        rank: 2,
        disqualification_reasons: [],
      },
      {
        quotation_id: 'quot-b',
        supplier_organization_id: 'org-supplier-b',
        total_price_minor: 210_000_000,
        submission_sequence: 2,
        is_eligible: true,
        rank: 1,
        disqualification_reasons: [],
      },
      {
        quotation_id: 'quot-a',
        supplier_organization_id: 'org-supplier-a',
        total_price_minor: 185_000_000,
        submission_sequence: 1,
        is_eligible: false,
        rank: null,
        disqualification_reasons: [
          { code: 'WARRANTY_BELOW_MINIMUM', reference: 'item-01' },
          { code: 'CREDENTIAL_UNVERIFIED' },
        ],
      },
    ],
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Tender Evaluation Request Mapping, Nullable Fields & Policy Guards', () => {
  it('maps exactly { expected_frozen_bid_set } and rejects invalid commitments', () => {
    const req = mapEvaluateTenderRequest(`  ${VALID_FROZEN_SET}  `)
    assert.deepEqual(req, { expected_frozen_bid_set: VALID_FROZEN_SET })

    for (const invalid of ['abc123', 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), `0x${VALID_FROZEN_SET}`, 'g'.repeat(64)]) {
      assert.throws(() => mapEvaluateTenderRequest(invalid), /frozen bid-set commitment/i)
    }

    assert.throws(() => mapEvaluateTenderRequest(''), /frozen bid-set commitment/i)
    assert.throws(() => mapEvaluateTenderRequest(null), /frozen bid-set commitment/i)
    assert.throws(() => mapEvaluateTenderRequest(undefined), /frozen bid-set commitment/i)
  })

  it('documents VITE_ENABLE_TENDER_EVALUATION=false default and evaluation contract note', () => {
    const envExamplePath = path.resolve(process.cwd(), '.env.example')
    const envExampleContent = fs.readFileSync(envExamplePath, 'utf8')
    assert.match(envExampleContent, /^VITE_ENABLE_TENDER_EVALUATION=false$/m)

    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /VITE_ENABLE_TENDER_EVALUATION=false/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /POST \/tenders\/\{id\}\/evaluate/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /GET \/tenders\/\{id\}\/evaluation/,
    )
  })

  it('disables award when COMPLETED returns null winner fields or nullable metadata', () => {
    const summary = mapEvaluationDtoToSummary(
      buildEvaluationDto({
        evaluation_id: null,
        frozen_bid_set: null,
        evaluation_method: null,
        algorithm_version: null,
        winner_quotation_id: null,
        winner_supplier_organization_id: null,
        evaluated_at: null,
        results: [],
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
      },
    )

    assert.equal(summary.evaluationId, null)
    assert.equal(summary.frozenBidSet, null)
    assert.equal(summary.evaluationMethod, 'lowest_price_eligible')
    assert.equal(summary.algorithmVersion, 'draft-1')
    assert.equal(summary.hasEligibleWinner, false)
    assert.equal(summary.winnerQuotationId, null)
    assert.equal(summary.winnerSupplierOrganizationId, null)
    assert.equal(summary.canAward, false)

    const mapped = mapBackendEvaluationToTenderResult(summary, FT001)
    assert.equal(mapped.recommendedQuotationId, undefined)
    assert.equal(mapped.isReadyToAward, false)
    assert.equal(mapped.noEligibleBids, true)
  })

  it('supports COMPLETED with backend lowest-price + earliest-sequence tie-break ranking and separates Midnight ZK status', () => {
    const dto = buildEvaluationDto()
    const summary = mapEvaluationDtoToSummary(dto, {
      isEndpointEnabled: true,
      activeRole: 'buyer',
    })

    assert.equal(summary.status, 'COMPLETED')
    assert.equal(summary.hasEligibleWinner, true)
    assert.equal(summary.winnerQuotationId, 'quot-b')
    assert.equal(summary.winnerSupplierOrganizationId, 'org-supplier-b')
    assert.equal(summary.canAward, false)
    assert.equal(summary.canEvaluate, false)
    assert.equal(
      summary.midnightVerificationStatus,
      'Not Verified (Pending Midnight)',
    )
    assert.deepEqual(
      summary.results.map((r) => [r.quotationId, r.rank, r.isEligible]),
      [
        ['quot-b', 1, true],
        ['quot-c', 2, true],
        ['quot-a', null, false],
      ],
    )

    const mappedResult = mapBackendEvaluationToTenderResult(summary, FT001)
    assert.equal(mappedResult.recommendedQuotationId, 'quot-b')
    assert.equal(mappedResult.recommendedAmountLkr, 2_100_000)
    assert.equal(mappedResult.isReadyToAward, false)
    assert.equal(
      mappedResult.midnightVerificationStatus,
      'Not Verified (Pending Midnight)',
    )
    assert.match(mappedResult.tieResolutionNote ?? '', /submission_sequence \(#2\)/)

    const disqualifiedRow = mappedResult.rows.find(
      (r) => r.quotationId === 'quot-a',
    )
    assert.equal(disqualifiedRow?.rank, undefined)
    assert.deepEqual(disqualifiedRow?.reasons, [
      'WARRANTY_BELOW_MINIMUM (item-01)',
      'CREDENTIAL_UNVERIFIED',
    ])
  })

  it('handles NOT_STARTED, PENDING, NO_ELIGIBLE_BID, NO_BIDS, and FAILED with nullable fields and award disabled', () => {
    const notStarted = mapEvaluationDtoToSummary(
      buildEvaluationDto({
        evaluation_id: null,
        status: 'NOT_STARTED',
        rule_commitment: null,
        frozen_bid_set: null,
        winner_quotation_id: null,
        winner_supplier_organization_id: null,
        evaluated_at: null,
        results: [],
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedFrozenBidSet: VALID_FROZEN_SET,
      },
    )
    assert.equal(notStarted.evaluationId, null)
    assert.equal(notStarted.frozenBidSet, null)
    assert.equal(notStarted.winnerQuotationId, null)
    assert.equal(notStarted.hasEligibleWinner, false)
    assert.equal(notStarted.canEvaluate, false)
    assert.equal(notStarted.canAward, false)

    for (const nonWinningStatus of [
      'PENDING',
      'NO_ELIGIBLE_BID',
      'NO_BIDS',
      'FAILED',
    ] as const) {
      const summary = mapEvaluationDtoToSummary(
        buildEvaluationDto({
          status: nonWinningStatus,
          winner_quotation_id: 'quot-should-be-ignored',
          winner_supplier_organization_id: 'org-should-be-ignored',
          evaluated_at: null,
          results:
            nonWinningStatus === 'NO_ELIGIBLE_BID'
              ? [
                  {
                    quotation_id: 'quot-only',
                    supplier_organization_id: 'org-only',
                    total_price_minor: 150_000_000,
                    submission_sequence: 1,
                    is_eligible: false,
                    rank: null,
                    disqualification_reasons: [
                      { code: 'EXCEEDS_BUDGET', reference: null },
                    ],
                  },
                ]
              : [],
        }),
        {
          isEndpointEnabled: true,
          activeRole: 'buyer',
          expectedFrozenBidSet: VALID_FROZEN_SET,
        },
      )

      assert.equal(summary.status, nonWinningStatus)
      assert.equal(summary.hasEligibleWinner, false)
      assert.equal(summary.winnerQuotationId, null)
      assert.equal(summary.winnerSupplierOrganizationId, null)
      assert.equal(summary.canAward, false)
      assert.equal(summary.canEvaluate, false)

      const mapped = mapBackendEvaluationToTenderResult(summary, FT001)
      assert.equal(mapped.recommendedQuotationId, undefined)
      assert.equal(mapped.isReadyToAward, false)
    }

    assert.equal(
      formatDisqualificationReason({ code: 'EXCEEDS_BUDGET', reference: null }),
      'EXCEEDS_BUDGET',
    )
  })

  it('requires a valid authoritative backend commitment and rejects mismatches', () => {
    const ready = buildEvaluationDto({
      status: 'NOT_STARTED',
      evaluation_id: null,
      winner_quotation_id: null,
      winner_supplier_organization_id: null,
      evaluated_at: null,
      results: [],
    })
    const options = {
      isEndpointEnabled: true,
      activeRole: 'buyer' as const,
      expectedFrozenBidSet: VALID_FROZEN_SET,
    }

    assert.equal(mapEvaluationDtoToSummary(ready, options).canEvaluate, true)
    for (const frozen_bid_set of [null, '', 'invalid', DIFFERENT_FROZEN_SET]) {
      const summary = mapEvaluationDtoToSummary({ ...ready, frozen_bid_set }, options)
      assert.equal(summary.canEvaluate, false)
      assert.ok(summary.evaluationBlockReason)
    }
    assert.equal(mapEvaluationDtoToSummary(ready, {
      ...options, activeRole: 'supplier',
    }).canEvaluate, false)
    assert.equal(mapEvaluationDtoToSummary(ready, {
      ...options, isLoadingStatus: true,
    }).canEvaluate, false)
    assert.equal(mapEvaluationDtoToSummary({ ...ready, status: 'FAILED' }, options).canEvaluate, false)
  })

  it('prevents evaluation trigger when VITE_ENABLE_TENDER_EVALUATION=false', () => {
    const summary = mapEvaluationDtoToSummary(
      buildEvaluationDto({
        status: 'NOT_STARTED',
        winner_quotation_id: null,
        winner_supplier_organization_id: null,
        results: [],
      }),
      {
        isEndpointEnabled: false,
        activeRole: 'buyer',
        expectedFrozenBidSet: VALID_FROZEN_SET,
      },
    )

    assert.equal(summary.canEvaluate, false)
    assert.match(
      summary.evaluationBlockReason ?? '',
      /VITE_ENABLE_TENDER_EVALUATION=false/,
    )
  })
})

describe('Tender Evaluation Mocked API Transport & Error Recovery', () => {
  it('calls GET /evaluation and POST /evaluate with buyer headers, expected_frozen_bid_set, and 120s timeout', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-123',
      refresh_token: 'buyer-refresh-123',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-uuid')

    assert.equal(
      assertBuyerEvaluationAccess('buyer', 'buyer-org-uuid'),
      'buyer-org-uuid',
    )
    assert.throws(
      () => assertBuyerEvaluationAccess('supplier', 'supplier-org-uuid'),
      /Only authorized buyer accounts/,
    )

    const { api, recorded, setHandler } = createMockEvaluationTransport()
    setHandler(async (req) => {
      if (req.method === 'GET') {
        return {
          status: 200,
          data: buildEvaluationDto({
            status: 'NOT_STARTED',
            evaluation_id: null,
            winner_quotation_id: null,
            winner_supplier_organization_id: null,
            evaluated_at: null,
            results: [],
          }),
        }
      }
      return {
        status: 200,
        data: buildEvaluationDto({ status: 'COMPLETED' }),
      }
    })

    const initial = await api.getEvaluationStatus('tender-uuid-1')
    assert.equal(initial.status, 'NOT_STARTED')
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, '/tenders/tender-uuid-1/evaluation')
    assert.equal(recorded[0].headers.authorization, 'Bearer buyer-token-123')
    assert.equal(recorded[0].headers['x-organization-id'], 'buyer-org-uuid')

    const evaluated = await api.evaluateTender('tender-uuid-1', {
      expected_frozen_bid_set: VALID_FROZEN_SET,
    })
    assert.equal(evaluated.status, 'COMPLETED')
    assert.equal(evaluated.winner_quotation_id, 'quot-b')
    assert.equal(recorded[1].method, 'POST')
    assert.equal(recorded[1].url, '/tenders/tender-uuid-1/evaluate')
    assert.deepEqual(recorded[1].data, {
      expected_frozen_bid_set: VALID_FROZEN_SET,
    })
    assert.equal(recorded[1].timeout, EVALUATION_REQUEST_TIMEOUT_MS)
  })

  it('marks a 409 response for GET refresh without auto-retrying POST /evaluate', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-123',
      refresh_token: 'buyer-refresh-123',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-uuid')

    const { api, recorded, setHandler } = createMockEvaluationTransport()
    let calls = 0
    setHandler(async (req) => {
      calls += 1
      if (req.method === 'POST') {
        return {
          status: 409,
          data: { detail: 'Frozen bid set conflict or evaluation already in progress.' },
        }
      }
      return {
        status: 200,
        data: buildEvaluationDto({ status: 'PENDING', evaluated_at: null, winner_quotation_id: null, winner_supplier_organization_id: null, results: [] }),
      }
    })

    let caught: unknown
    try {
      await api.evaluateTender('tender-uuid-1', {
        expected_frozen_bid_set: DIFFERENT_FROZEN_SET,
      })
    } catch (err) {
      caught = err
    }

    assert.ok(isAppApiError(caught))
    assert.equal(calls, 1)
    assert.equal(recorded.length, 1)
    assert.equal(shouldRefreshEvaluationAfterError(caught), true)

    const refreshed = await api.getEvaluationStatus('tender-uuid-1')
    assert.equal(refreshed.status, 'PENDING')
    assert.equal(recorded.length, 2)
  })
})

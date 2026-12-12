import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import {
  assertBuyerVerificationAccess,
  createVerificationApi,
} from '../src/services/api/verificationApiCore'
import type { TenderVerificationResponseDto } from '../src/types/verificationApi'
import {
  TENDER_VERIFICATION_REQUEST_TIMEOUT_MS,
  formatTenderVerificationError,
  isDemoVerificationSource,
  mapTenderVerificationDtoToSummary,
  mapTriggerTenderVerificationRequest,
  shouldRefreshTenderVerificationAfterError,
} from '../src/utils/tenderVerification'

const FT001 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-001')!

interface RecordedVerificationRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockVerificationTransport() {
  const recorded: RecordedVerificationRequest[] = []
  let nextHandler: (
    req: RecordedVerificationRequest,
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

    const req: RecordedVerificationRequest = {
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
    api: createVerificationApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildVerificationDto(
  overrides: Partial<TenderVerificationResponseDto> = {},
): TenderVerificationResponseDto {
  return {
    verification_id: 'ver-uuid-001',
    evaluation_id: 'eval-uuid-001',
    tender_id: FT001.id,
    status: 'VERIFIED',
    verification_source: 'MIDNIGHT',
    proof_ref: 'midnight_proof_ref_abc123',
    rule_commitment: 'rule_commit_001',
    frozen_bid_set: 'frozen_set_xyz789',
    eligibility_attestation_digest: 'elig_digest_987',
    winner_quotation_id: 'quot-b',
    selection_status: 'WINNER_SELECTED',
    bid_count: 3,
    circuit_version: 'compact-v1.0.0',
    network: 'midnight-testnet',
    midnight_tx_id: 'midnight_tx_0123456789abcdef',
    generated_at: '2026-12-12T07:10:00+00:00',
    verified_at: '2026-12-12T07:12:00+00:00',
    error_code: null,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Tender-Level Midnight Verification Contracts, States & Source Isolation', () => {
  it('maps strictly { expected_evaluation_id, expected_frozen_bid_set } and documents VITE_ENABLE_MIDNIGHT_VERIFICATION=false', () => {
    const req = mapTriggerTenderVerificationRequest({
      expectedEvaluationId: ' eval-uuid-001 ',
      expectedFrozenBidSet: ' frozen_set_xyz789 ',
    })
    assert.deepEqual(req, {
      expected_evaluation_id: 'eval-uuid-001',
      expected_frozen_bid_set: 'frozen_set_xyz789',
    })

    assert.throws(
      () =>
        mapTriggerTenderVerificationRequest({
          expectedEvaluationId: '',
          expectedFrozenBidSet: 'frozen_set_xyz789',
        }),
      /expected_evaluation_id/i,
    )
    assert.throws(
      () =>
        mapTriggerTenderVerificationRequest({
          expectedEvaluationId: 'eval-uuid-001',
          expectedFrozenBidSet: null,
        }),
      /expected_frozen_bid_set/i,
    )

    const envExamplePath = path.resolve(process.cwd(), '.env.example')
    const envExampleContent = fs.readFileSync(envExamplePath, 'utf8')
    assert.match(
      envExampleContent,
      /^VITE_ENABLE_MIDNIGHT_VERIFICATION=false$/m,
    )
    assert.match(
      MODULE_CONTRACTS.midnight.missingContractNote,
      /VITE_ENABLE_MIDNIGHT_VERIFICATION=false/,
    )
    assert.match(
      MODULE_CONTRACTS.midnight.missingContractNote,
      /POST \/tenders\/\{id\}\/verification/,
    )
    assert.match(
      MODULE_CONTRACTS.midnight.missingContractNote,
      /GET \/tenders\/\{id\}\/verification/,
    )
  })

  it('keeps GENERATED distinct from VERIFIED and handles all 6 statuses + nullable evidence cleanly', () => {
    const generated = mapTenderVerificationDtoToSummary(
      buildVerificationDto({
        status: 'GENERATED',
        verified_at: null,
        midnight_tx_id: null,
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-uuid-001',
        expectedFrozenBidSet: 'frozen_set_xyz789',
      },
    )
    assert.equal(generated.status, 'GENERATED')
    assert.equal(generated.isGeneratedOnly, true)
    assert.equal(generated.isVerified, false)
    assert.equal(generated.isGenuineMidnightVerified, false)
    assert.equal(generated.verifiedAt, null)
    assert.equal(generated.midnightTxId, null)
    assert.equal(generated.canAward, false)
    assert.equal(generated.canInitializeEscrow, false)
    assert.match(generated.statusSummaryLabel, /Not Verified Yet/i)

    for (const status of [
      'NOT_STARTED',
      'PENDING',
      'FAILED',
      'NOT_APPLICABLE',
    ] as const) {
      const summary = mapTenderVerificationDtoToSummary(
        buildVerificationDto({
          verification_id: null,
          status,
          verification_source: null,
          proof_ref: null,
          rule_commitment: null,
          frozen_bid_set: null,
          eligibility_attestation_digest: null,
          winner_quotation_id:
            status === 'NOT_APPLICABLE' ? 'should-clear-when-no-eligible' : null,
          selection_status:
            status === 'NOT_APPLICABLE' ? 'NO_ELIGIBLE_BID' : null,
          bid_count: status === 'NOT_APPLICABLE' ? 2 : null,
          circuit_version: null,
          network: null,
          midnight_tx_id: null,
          generated_at: null,
          verified_at: null,
          error_code: status === 'FAILED' ? 'PROVER_TIMEOUT' : null,
        }),
        {
          isEndpointEnabled: true,
          activeRole: 'buyer',
          expectedEvaluationId: 'eval-uuid-001',
          expectedFrozenBidSet: 'frozen_set_xyz789',
        },
      )

      assert.equal(summary.status, status)
      assert.equal(summary.verificationId, null)
      assert.equal(summary.proofRef, null)
      assert.equal(summary.midnightTxId, null)
      assert.equal(summary.isVerified, false)
      assert.equal(summary.isGenuineMidnightVerified, false)
      assert.equal(summary.canAward, false)
      assert.equal(summary.canInitializeEscrow, false)
      assert.equal(
        summary.canVerify,
        status === 'NOT_STARTED' || status === 'FAILED',
      )
      if (status === 'NOT_APPLICABLE') {
        assert.equal(summary.selectionStatus, 'NO_ELIGIBLE_BID')
        assert.equal(summary.winnerQuotationId, null)
      }
    }
  })

  it('distinguishes DEMO authorization from genuine Midnight verification and supports separate selection_status', () => {
    assert.equal(isDemoVerificationSource('DEMO'), true)
    assert.equal(isDemoVerificationSource('MIDNIGHT'), false)

    const demoVerified = mapTenderVerificationDtoToSummary(
      buildVerificationDto({
        status: 'VERIFIED',
        verification_source: 'DEMO',
        selection_status: 'WINNER_SELECTED',
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-uuid-001',
        expectedFrozenBidSet: 'frozen_set_xyz789',
      },
    )

    assert.equal(demoVerified.status, 'VERIFIED')
    assert.equal(demoVerified.selectionStatus, 'WINNER_SELECTED')
    assert.equal(demoVerified.isVerified, true)
    assert.equal(demoVerified.isDemoAuthorized, true)
    assert.equal(demoVerified.isGenuineMidnightVerified, false)
    assert.match(demoVerified.statusSummaryLabel, /DEMO Authorized/i)

    const genuineMidnight = mapTenderVerificationDtoToSummary(
      buildVerificationDto({
        status: 'VERIFIED',
        verification_source: 'MIDNIGHT',
        selection_status: 'NO_ELIGIBLE_BID',
        winner_quotation_id: null,
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-uuid-001',
        expectedFrozenBidSet: 'frozen_set_xyz789',
      },
    )

    assert.equal(genuineMidnight.status, 'VERIFIED')
    assert.equal(genuineMidnight.selectionStatus, 'NO_ELIGIBLE_BID')
    assert.equal(genuineMidnight.winnerQuotationId, null)
    assert.equal(genuineMidnight.isDemoAuthorized, false)
    assert.equal(genuineMidnight.isGenuineMidnightVerified, true)
    assert.equal(genuineMidnight.canAward, false)
    assert.equal(genuineMidnight.canInitializeEscrow, false)
  })

  it('flags commitment/evaluation mismatches and disables trigger when VITE_ENABLE_MIDNIGHT_VERIFICATION=false', () => {
    const mismatch = mapTenderVerificationDtoToSummary(
      buildVerificationDto({
        status: 'VERIFIED',
        verification_source: 'MIDNIGHT',
        evaluation_id: 'eval-old-000',
        frozen_bid_set: 'frozen_old_000',
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-uuid-001',
        expectedFrozenBidSet: 'frozen_set_xyz789',
      },
    )

    assert.equal(mismatch.hasCommitmentMismatch, true)
    assert.equal(mismatch.isGenuineMidnightVerified, false)
    assert.equal(mismatch.canVerify, false)
    assert.match(mismatch.commitmentMismatchReason ?? '', /Evaluation ID mismatch/)
    assert.match(
      mismatch.commitmentMismatchReason ?? '',
      /Frozen bid-set commitment mismatch/,
    )

    const flagDisabled = mapTenderVerificationDtoToSummary(
      buildVerificationDto({ status: 'NOT_STARTED' }),
      {
        isEndpointEnabled: false,
        activeRole: 'buyer',
        expectedEvaluationId: 'eval-uuid-001',
        expectedFrozenBidSet: 'frozen_set_xyz789',
      },
    )
    assert.equal(flagDisabled.canVerify, false)
    assert.match(
      flagDisabled.verificationBlockReason ?? '',
      /VITE_ENABLE_MIDNIGHT_VERIFICATION=false/,
    )
  })
})

describe('Tender-Level Midnight Verification Mocked API Transport & 409/503 Recovery', () => {
  it('calls GET and POST /tenders/{id}/verification with buyer headers, commitments, and 120s timeout', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-xyz',
      refresh_token: 'buyer-refresh-xyz',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-uuid')

    assert.equal(
      assertBuyerVerificationAccess('buyer', 'buyer-org-uuid'),
      'buyer-org-uuid',
    )
    assert.throws(
      () => assertBuyerVerificationAccess('auditor', 'auditor-org-uuid'),
      /Only authorized buyer accounts/,
    )

    const { api, recorded, setHandler } = createMockVerificationTransport()
    setHandler(async (req) => {
      if (req.method === 'GET') {
        return {
          status: 200,
          data: buildVerificationDto({
            status: 'NOT_STARTED',
            verification_id: null,
            proof_ref: null,
            midnight_tx_id: null,
            generated_at: null,
            verified_at: null,
          }),
        }
      }
      return {
        status: 200,
        data: buildVerificationDto({
          status: 'GENERATED',
          verified_at: null,
          midnight_tx_id: null,
        }),
      }
    })

    const initial = await api.getTenderVerification('tender-uuid-1')
    assert.equal(initial.status, 'NOT_STARTED')
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, '/tenders/tender-uuid-1/verification')
    assert.equal(recorded[0].headers.authorization, 'Bearer buyer-token-xyz')
    assert.equal(recorded[0].headers['x-organization-id'], 'buyer-org-uuid')

    const triggered = await api.triggerTenderVerification('tender-uuid-1', {
      expected_evaluation_id: 'eval-uuid-001',
      expected_frozen_bid_set: 'frozen_set_xyz789',
    })
    assert.equal(triggered.status, 'GENERATED')
    assert.equal(recorded[1].method, 'POST')
    assert.equal(recorded[1].url, '/tenders/tender-uuid-1/verification')
    assert.deepEqual(recorded[1].data, {
      expected_evaluation_id: 'eval-uuid-001',
      expected_frozen_bid_set: 'frozen_set_xyz789',
    })
    assert.equal(recorded[1].timeout, TENDER_VERIFICATION_REQUEST_TIMEOUT_MS)
  })

  it('refreshes GET /verification after 409 commitment conflict and 503 outage without auto-retrying POST', async () => {
    authSession.setTokens({
      access_token: 'buyer-token-xyz',
      refresh_token: 'buyer-refresh-xyz',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-uuid')

    const { api, recorded, setHandler } = createMockVerificationTransport()
    let step = 0
    setHandler(async (req) => {
      step += 1
      if (req.method === 'POST' && step === 1) {
        return {
          status: 409,
          data: { detail: 'Commitment mismatch for expected_frozen_bid_set.' },
        }
      }
      if (req.method === 'POST' && step === 3) {
        return {
          status: 503,
          data: { detail: 'Midnight prover backend temporarily unavailable.' },
        }
      }
      return {
        status: 200,
        data: buildVerificationDto({
          status: 'FAILED',
          error_code: 'COMMITMENT_MISMATCH',
          verified_at: null,
        }),
      }
    })

    let conflictErr: unknown
    try {
      await api.triggerTenderVerification('tender-uuid-1', {
        expected_evaluation_id: 'eval-uuid-001',
        expected_frozen_bid_set: 'stale_frozen_set',
      })
    } catch (err) {
      conflictErr = err
    }

    assert.ok(isAppApiError(conflictErr))
    assert.equal(shouldRefreshTenderVerificationAfterError(conflictErr), true)
    assert.match(
      formatTenderVerificationError(conflictErr, 'Fallback'),
      /HTTP 409/,
    )
    assert.equal(recorded.length, 1)

    const refreshed = await api.getTenderVerification('tender-uuid-1')
    assert.equal(refreshed.status, 'FAILED')
    assert.equal(refreshed.error_code, 'COMMITMENT_MISMATCH')
    assert.equal(recorded.length, 2)

    let outageErr: unknown
    try {
      await api.triggerTenderVerification('tender-uuid-1', {
        expected_evaluation_id: 'eval-uuid-001',
        expected_frozen_bid_set: 'frozen_set_xyz789',
      })
    } catch (err) {
      outageErr = err
    }

    assert.ok(isAppApiError(outageErr))
    assert.equal(shouldRefreshTenderVerificationAfterError(outageErr), true)
    assert.match(
      formatTenderVerificationError(outageErr, 'Fallback'),
      /HTTP 503/,
    )
    assert.equal(recorded.length, 3)
  })
})

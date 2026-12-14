import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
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

const TENDER_ID = '10000000-0000-4000-8000-000000000001'
const EVALUATION_ID = '10000000-0000-4000-8000-000000000002'
const VERIFICATION_ID = '10000000-0000-4000-8000-000000000003'
const WINNER_ID = '10000000-0000-4000-8000-000000000004'
const OTHER_EVALUATION_ID = '10000000-0000-4000-8000-000000000005'
const FROZEN_SET = 'a'.repeat(64)
const OTHER_FROZEN_SET = 'b'.repeat(64)
const RULE_COMMITMENT = 'c'.repeat(64)
const ATTESTATION_DIGEST = 'd'.repeat(64)

const buyerOptions = {
  isEndpointEnabled: true,
  activeRole: 'buyer' as const,
  expectedEvaluationId: EVALUATION_ID,
  expectedFrozenBidSet: FROZEN_SET,
}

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
    verification_id: VERIFICATION_ID,
    evaluation_id: EVALUATION_ID,
    tender_id: TENDER_ID,
    status: 'VERIFIED',
    verification_source: 'MIDNIGHT',
    proof_ref: 'midnight_proof_ref_abc123',
    rule_commitment: RULE_COMMITMENT,
    frozen_bid_set: FROZEN_SET,
    eligibility_attestation_digest: ATTESTATION_DIGEST,
    winner_quotation_id: WINNER_ID,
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


function buildNotStartedDto(
  overrides: Partial<TenderVerificationResponseDto> = {},
): TenderVerificationResponseDto {
  return buildVerificationDto({
    status: 'NOT_STARTED',
    verification_id: null,
    proof_ref: null,
    eligibility_attestation_digest: null,
    winner_quotation_id: null,
    selection_status: null,
    circuit_version: null,
    network: null,
    midnight_tx_id: null,
    generated_at: null,
    verified_at: null,
    ...overrides,
  })
}

afterEach(() => {
  authSession.clearSession()
})

describe('Tender-Level Midnight Verification Contracts, States & Source Isolation', () => {
  it('maps strictly { expected_evaluation_id, expected_frozen_bid_set } and documents VITE_ENABLE_MIDNIGHT_VERIFICATION=false', () => {
    const req = mapTriggerTenderVerificationRequest({
      expectedEvaluationId: ` ${EVALUATION_ID} `,
      expectedFrozenBidSet: ` ${FROZEN_SET} `,
    })
    assert.deepEqual(req, {
      expected_evaluation_id: EVALUATION_ID,
      expected_frozen_bid_set: FROZEN_SET,
    })

    assert.throws(
      () =>
        mapTriggerTenderVerificationRequest({
          expectedEvaluationId: '',
          expectedFrozenBidSet: FROZEN_SET,
        }),
      /expected_evaluation_id/i,
    )
    assert.throws(
      () =>
        mapTriggerTenderVerificationRequest({
          expectedEvaluationId: EVALUATION_ID,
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
        winner_quotation_id: null,
        selection_status: null,
        verified_at: null,
        midnight_tx_id: null,
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: EVALUATION_ID,
        expectedFrozenBidSet: FROZEN_SET,
      },
    )
    assert.equal(generated.status, 'GENERATED')
    assert.equal(generated.isGeneratedOnly, true)
    assert.equal(generated.isVerified, false)
    assert.equal(generated.isGenuineMidnightVerified, false)
    assert.equal(generated.verifiedAt, null)
    assert.equal(generated.midnightTxId, null)
    assert.equal(generated.canVerify, true)
    assert.equal(generated.winnerQuotationId, null)
    assert.equal(generated.selectionStatus, null)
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
          verification_source: 'MIDNIGHT',
          proof_ref: null,
          rule_commitment: null,
          frozen_bid_set: null,
          eligibility_attestation_digest: null,
          winner_quotation_id:
            status === 'NOT_APPLICABLE' ? 'should-clear-when-no-eligible' : null,
          selection_status:
            status === 'NOT_APPLICABLE' ? 'NO_ELIGIBLE_BID' : null,
          bid_count: 0,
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
          expectedEvaluationId: EVALUATION_ID,
          expectedFrozenBidSet: FROZEN_SET,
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
      assert.equal(summary.canVerify, false)
      assert.equal(summary.selectionStatus, null)
      assert.equal(summary.winnerQuotationId, null)
    }
  })

  it('distinguishes local DEMO simulation from genuine Midnight verification and supports separate selection_status', () => {
    assert.equal(isDemoVerificationSource('DEMO'), true)
    assert.equal(isDemoVerificationSource('MIDNIGHT'), false)

    const demoVerified = mapTenderVerificationDtoToSummary(
      buildVerificationDto({
        status: 'VERIFIED',
        verification_source: 'DEMO',
        proof_ref: null,
        midnight_tx_id: null,
        selection_status: 'WINNER_SELECTED',
      }),
      {
        ...buyerOptions,
        isSimulated: true,
        isEndpointEnabled: false,
      },
    )

    assert.equal(demoVerified.status, 'VERIFIED')
    assert.equal(demoVerified.selectionStatus, 'WINNER_SELECTED')
    assert.equal(demoVerified.isVerified, true)
    assert.equal(demoVerified.isDemoAuthorized, true)
    assert.equal(demoVerified.isGenuineMidnightVerified, false)
    assert.match(demoVerified.statusSummaryLabel, /DEMO Simulation/i)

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
        expectedEvaluationId: EVALUATION_ID,
        expectedFrozenBidSet: FROZEN_SET,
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
        evaluation_id: OTHER_EVALUATION_ID,
        frozen_bid_set: OTHER_FROZEN_SET,
      }),
      {
        isEndpointEnabled: true,
        activeRole: 'buyer',
        expectedEvaluationId: EVALUATION_ID,
        expectedFrozenBidSet: FROZEN_SET,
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
      buildNotStartedDto(),
      {
        isEndpointEnabled: false,
        activeRole: 'buyer',
        expectedEvaluationId: EVALUATION_ID,
        expectedFrozenBidSet: FROZEN_SET,
      },
    )
    assert.equal(flagDisabled.canVerify, false)
    assert.match(
      flagDisabled.verificationBlockReason ?? '',
      /VITE_ENABLE_MIDNIGHT_VERIFICATION=false/,
    )
  })

  it('rejects malformed UUIDs and noncanonical frozen commitments', () => {
    for (const invalidId of ['eval-uuid-001', 'not-a-uuid']) {
      assert.throws(
        () => mapTriggerTenderVerificationRequest({
          expectedEvaluationId: invalidId,
          expectedFrozenBidSet: FROZEN_SET,
        }),
        /expected_evaluation_id/i,
      )
    }

    for (const invalidHash of [
      'a'.repeat(63),
      'a'.repeat(65),
      'A'.repeat(64),
      'g'.repeat(64),
    ]) {
      assert.throws(
        () => mapTriggerTenderVerificationRequest({
          expectedEvaluationId: EVALUATION_ID,
          expectedFrozenBidSet: invalidHash,
        }),
        /expected_frozen_bid_set/i,
      )
    }
  })

  it('allows only a matching authoritative NOT_STARTED record with accepted bids', () => {
    const ready = buildNotStartedDto()
    assert.equal(mapTenderVerificationDtoToSummary(ready, buyerOptions).canVerify, true)

    const blockedRecords: Partial<TenderVerificationResponseDto>[] = [
      { evaluation_id: null },
      { frozen_bid_set: null },
      { evaluation_id: OTHER_EVALUATION_ID },
      { frozen_bid_set: OTHER_FROZEN_SET },
      { bid_count: 0 },
      { bid_count: 6 },
      { verification_source: 'DEMO' },
      { verification_source: 'UNKNOWN' },
      { status: 'PENDING' },
      { status: 'FAILED' },
      { status: 'NOT_APPLICABLE' },
      { error_code: 'PROVER_TIMEOUT' },
    ]
    for (const overrides of blockedRecords) {
      const result = mapTenderVerificationDtoToSummary(
        buildNotStartedDto(overrides),
        buyerOptions,
      )
      assert.equal(result.canVerify, false, JSON.stringify(overrides))
    }

    assert.equal(mapTenderVerificationDtoToSummary(ready, {
      ...buyerOptions,
      activeRole: 'supplier',
    }).canVerify, false)
    assert.equal(mapTenderVerificationDtoToSummary(ready, {
      ...buyerOptions,
      isLoadingStatus: true,
    }).canVerify, false)
    assert.equal(mapTenderVerificationDtoToSummary(ready, {
      ...buyerOptions,
      expectedFrozenBidSet: null,
    }).canVerify, false)
  })

  it('blocks incomplete GENERATED records and withholds unverified selection', () => {
    const generated = buildVerificationDto({
      status: 'GENERATED',
      verified_at: null,
    })
    const resumable = mapTenderVerificationDtoToSummary(generated, buyerOptions)
    assert.equal(resumable.canVerify, true)
    assert.equal(resumable.isVerified, false)
    assert.equal(resumable.winnerQuotationId, null)
    assert.equal(resumable.selectionStatus, null)

    for (const overrides of [
      { proof_ref: null },
      { verification_id: null },
      { eligibility_attestation_digest: null },
      { circuit_version: null },
      { generated_at: null },
    ]) {
      assert.equal(mapTenderVerificationDtoToSummary(
        { ...generated, ...overrides },
        buyerOptions,
      ).canVerify, false, JSON.stringify(overrides))
    }
  })

  it('does not trust VERIFIED alone or accept backend DEMO as a proof', () => {
    const verified = mapTenderVerificationDtoToSummary(
      buildVerificationDto(),
      buyerOptions,
    )
    assert.equal(verified.isGenuineMidnightVerified, true)
    assert.equal(verified.winnerQuotationId, WINNER_ID)
    assert.equal(verified.canVerify, false)
    assert.equal(verified.canAward, false)
    assert.equal(verified.canInitializeEscrow, false)

    const invalidEvidence: Partial<TenderVerificationResponseDto>[] = [
      { verification_source: 'DEMO' },
      { verification_source: 'UNKNOWN' },
      { verification_source: null },
      { verification_id: null },
      { proof_ref: null },
      { rule_commitment: null },
      { eligibility_attestation_digest: null },
      { network: null },
      { circuit_version: null },
      { verified_at: null },
      { verified_at: '2026-12-12T07:00:00+00:00' },
      { winner_quotation_id: null },
      { selection_status: 'NO_ELIGIBLE_BID' },
      { frozen_bid_set: null },
      { error_code: 'PROVER_TIMEOUT' },
    ]
    for (const overrides of invalidEvidence) {
      const summary = mapTenderVerificationDtoToSummary(
        buildVerificationDto(overrides),
        buyerOptions,
      )
      assert.equal(summary.isVerified, false, JSON.stringify(overrides))
      assert.equal(summary.isGenuineMidnightVerified, false)
      assert.equal(summary.isDemoAuthorized, false)
      assert.equal(summary.winnerQuotationId, null)
      assert.equal(summary.selectionStatus, null)
      assert.equal(summary.canAward, false)
      assert.equal(summary.canInitializeEscrow, false)
    }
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
          data: buildNotStartedDto(),
        }
      }
      return {
        status: 200,
        data: buildVerificationDto({
          status: 'GENERATED',
          winner_quotation_id: null,
          selection_status: null,
          verified_at: null,
          midnight_tx_id: null,
        }),
      }
    })

    const initial = await api.getTenderVerification(TENDER_ID)
    assert.equal(initial.status, 'NOT_STARTED')
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, `/tenders/${TENDER_ID}/verification`)
    assert.equal(recorded[0].headers.authorization, 'Bearer buyer-token-xyz')
    assert.equal(recorded[0].headers['x-organization-id'], 'buyer-org-uuid')

    const triggered = await api.triggerTenderVerification(TENDER_ID, {
      expected_evaluation_id: EVALUATION_ID,
      expected_frozen_bid_set: FROZEN_SET,
    })
    assert.equal(triggered.status, 'GENERATED')
    assert.equal(recorded[1].method, 'POST')
    assert.equal(recorded[1].url, `/tenders/${TENDER_ID}/verification`)
    assert.deepEqual(recorded[1].data, {
      expected_evaluation_id: EVALUATION_ID,
      expected_frozen_bid_set: FROZEN_SET,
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
      await api.triggerTenderVerification(TENDER_ID, {
        expected_evaluation_id: EVALUATION_ID,
        expected_frozen_bid_set: OTHER_FROZEN_SET,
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

    const refreshed = await api.getTenderVerification(TENDER_ID)
    assert.equal(refreshed.status, 'FAILED')
    assert.equal(refreshed.error_code, 'COMMITMENT_MISMATCH')
    assert.equal(recorded.length, 2)

    let outageErr: unknown
    try {
      await api.triggerTenderVerification(TENDER_ID, {
        expected_evaluation_id: EVALUATION_ID,
        expected_frozen_bid_set: FROZEN_SET,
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

    await api.getTenderVerification(TENDER_ID)
    assert.deepEqual(recorded.map((request) => request.method), [
      'POST', 'GET', 'POST', 'GET',
    ])
  })
})

import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { INITIAL_MOCK_ANALYSIS_RESULTS } from '../src/data/mockAnalysisResults'
import { INITIAL_MOCK_QUOTATIONS } from '../src/data/mockQuotations'
import { INITIAL_MOCK_TENDERS } from '../src/data/mockTenders'
import {
  INITIAL_INTEGRITY_RECORDS,
  INITIAL_VERIFICATION_REQUIREMENTS,
} from '../src/data/mockVerifications'
import { AppApiError, isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createTenderApi } from '../src/services/api/tenderApiCore'
import type { Tender, TenderClosureStatus } from '../src/types/tender'
import type { TenderClosureStatusResponseDto } from '../src/types/tenderApi'
import { evaluateTenderSubmissions } from '../src/utils/evaluationEngine'
import {
  CLOSURE_REQUEST_TIMEOUT_MS,
  evaluateTenderClosureSummary,
  mapCloseTenderRequest,
  mapClosureStatusDtoToDomain,
  shouldRefreshClosureAfterError,
} from '../src/utils/tenderClosure'

const FT001 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-001')!
const FT008 = INITIAL_MOCK_TENDERS.find((t) => t.reference === 'FT-2026-008')!

const VALID_TX_HASH =
  'b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef012'

interface RecordedClosureRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockClosureTransport() {
  const recorded: RecordedClosureRequest[] = []
  let nextHandler: (
    req: RecordedClosureRequest,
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

    const req: RecordedClosureRequest = {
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
    api: createTenderApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildClosureDto(
  overrides: Partial<TenderClosureStatusResponseDto> = {},
): TenderClosureStatusResponseDto {
  return {
    tender_id: 'tender-uuid-close-001',
    tender_status: 'published',
    rule_version: 3,
    closure_state: 'READY',
    rule_commitment: `0x${'a'.repeat(64)}`,
    frozen_bid_set: null,
    accepted_bid_count: null,
    cardano_tx_id: null,
    confirmations: null,
    network: null,
    explorer_url: null,
    submission_deadline: '2026-12-10T12:00:00+00:00',
    closed_at: null,
    deadline_passed: true,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Tender Closure Readiness, State Transitions & Evaluation Gating', () => {
  it('validates expected_rule_version request mapping and maps all 7 closure states with nullable blockchain fields', () => {
    assert.deepEqual(mapCloseTenderRequest(3), { expected_rule_version: 3 })
    assert.throws(() => mapCloseTenderRequest(0))
    assert.throws(() => mapCloseTenderRequest(-1))
    assert.throws(() => mapCloseTenderRequest(1.5))

    const states = [
      'NOT_READY',
      'READY',
      'PENDING',
      'RECONCILIATION_REQUIRED',
      'CLOSED',
      'NO_BIDS',
      'INCONSISTENT',
    ] as const

    for (const closure_state of states) {
      const mapped = mapClosureStatusDtoToDomain(
        buildClosureDto({
          closure_state,
          tender_status:
            closure_state === 'CLOSED' || closure_state === 'NO_BIDS'
              ? 'closed'
              : 'published',
          frozen_bid_set:
            closure_state === 'CLOSED' ? `0x${'f'.repeat(64)}` : null,
          accepted_bid_count:
            closure_state === 'NO_BIDS'
              ? 0
              : closure_state === 'CLOSED'
                ? 4
                : null,
          cardano_tx_id: closure_state === 'CLOSED' ? VALID_TX_HASH : null,
          confirmations: closure_state === 'CLOSED' ? 3 : null,
          network: closure_state === 'CLOSED' ? 'preprod' : null,
          explorer_url:
            closure_state === 'CLOSED'
              ? `https://preprod.cardanoscan.io/transaction/${VALID_TX_HASH}`
              : null,
          closed_at:
            closure_state === 'CLOSED' || closure_state === 'NO_BIDS'
              ? '2026-12-10T12:05:00+00:00'
              : null,
        }),
      )
      assert.equal(mapped.closureState, closure_state)
      assert.equal(mapped.ruleVersion, 3)
      if (closure_state === 'CLOSED') {
        assert.equal(mapped.acceptedBidCount, 4)
        assert.equal(mapped.confirmations, 3)
        assert.equal(mapped.cardanoTxId, VALID_TX_HASH)
      } else if (closure_state === 'NO_BIDS') {
        assert.equal(mapped.acceptedBidCount, 0)
        assert.equal(mapped.frozenBidSet, null)
      } else {
        assert.equal(mapped.acceptedBidCount, null)
        assert.equal(mapped.frozenBidSet, null)
        assert.equal(mapped.closedAt, null)
      }
    }
  })

  it('disables Demo closure before submission deadline and unlocks only after deadline elapses', () => {
    const beforeDeadlineMs = Date.parse('2026-12-12T10:00:00Z')
    const afterDeadlineMs = Date.parse('2026-12-20T10:00:00Z')
    const quotes = INITIAL_MOCK_QUOTATIONS.filter((q) => q.tenderId === FT001.id)

    const preDeadline = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotes,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: beforeDeadlineMs,
    })
    assert.ok(preDeadline)
    assert.equal(preDeadline.state, 'NOT_READY')
    assert.equal(preDeadline.deadlinePassed, false)
    assert.equal(preDeadline.canClose, false)
    assert.equal(preDeadline.canEvaluate, false)
    assert.equal(preDeadline.isSimulated, true)

    const postDeadline = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotes,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.ok(postDeadline)
    assert.equal(postDeadline.state, 'READY')
    assert.equal(postDeadline.deadlinePassed, true)
    assert.equal(postDeadline.canClose, true)
    assert.equal(postDeadline.canEvaluate, false)
    assert.equal(postDeadline.acceptedBidCount, quotes.length)
    assert.equal(postDeadline.frozenBidSetCommitment, null)
  })

  it('supports PENDING, RECONCILIATION_REQUIRED, INCONSISTENT, and CLOSED states including all accepted bids before eligibility filtering', () => {
    const afterDeadlineMs = Date.parse('2026-12-20T10:00:00Z')
    const baseQuotes = INITIAL_MOCK_QUOTATIONS.filter(
      (q) => q.tenderId === FT001.id,
    )
    const quotesWithDraftAndWithdrawn = [
      ...baseQuotes,
      {
        ...baseQuotes[0],
        id: 'quot-draft-excluded',
        quotationReference: 'QT-DRAFT-EXCL',
        status: 'Draft' as const,
      },
      {
        ...baseQuotes[0],
        id: 'quot-withdrawn-excluded',
        quotationReference: 'QT-WITHDRAWN-EXCL',
        status: 'Withdrawn' as const,
      },
    ]

    const pendingSummary = evaluateTenderClosureSummary({
      tender: FT001,
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      isProcessing: true,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(pendingSummary?.state, 'PENDING')
    assert.equal(pendingSummary?.canClose, false)
    assert.equal(pendingSummary?.canEvaluate, false)

    const reconSummary = evaluateTenderClosureSummary({
      tender: { ...FT001, closureState: 'RECONCILIATION_REQUIRED' },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(reconSummary?.state, 'RECONCILIATION_REQUIRED')
    assert.equal(reconSummary?.canClose, false)
    assert.equal(reconSummary?.canEvaluate, false)

    const inconsistentSummary = evaluateTenderClosureSummary({
      tender: { ...FT001, closureState: 'INCONSISTENT' },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(inconsistentSummary?.state, 'INCONSISTENT')
    assert.equal(inconsistentSummary?.canClose, true)
    assert.equal(inconsistentSummary?.canEvaluate, false)

    const closedSummary = evaluateTenderClosureSummary({
      tender: {
        ...FT001,
        status: 'Closed',
        closureState: 'CLOSED',
        progress: { ...FT001.progress, submissionClosed: true },
      },
      quotations: quotesWithDraftAndWithdrawn,
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.ok(closedSummary)
    assert.equal(closedSummary.state, 'CLOSED')
    assert.equal(closedSummary.acceptedBidCount, baseQuotes.length)
    assert.equal(closedSummary.excludedDraftCount, 1)
    assert.equal(
      closedSummary.orderedSubmissionRefs.length,
      baseQuotes.length,
    )
    assert.match(
      closedSummary.frozenBidSetCommitment ?? '',
      /^DEMO-SIMULATED-FROZEN-SET-/,
    )
    assert.equal(closedSummary.canEvaluate, true)
  })

  it('treats NO_BIDS as terminal (zero accepted bids, no winner, award, or escrow)', () => {
    assert.ok(FT008, 'FT-2026-008 empty post-deadline fixture must exist')
    const afterDeadlineMs = Date.parse('2026-12-12T10:00:00Z')

    const readyEmpty = evaluateTenderClosureSummary({
      tender: FT008,
      quotations: [],
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(readyEmpty?.state, 'READY')
    assert.equal(readyEmpty?.canClose, true)
    assert.equal(readyEmpty?.canEvaluate, false)

    const noBidsTerminal = evaluateTenderClosureSummary({
      tender: {
        ...FT008,
        status: 'Closed',
        closureState: 'NO_BIDS',
        acceptedBidCount: 0,
        progress: { ...FT008.progress, submissionClosed: true },
      },
      quotations: [],
      isIntegrationMode: false,
      activeRole: 'buyer',
      nowMs: afterDeadlineMs,
    })
    assert.equal(noBidsTerminal?.state, 'NO_BIDS')
    assert.equal(noBidsTerminal?.isEmptyTender, true)
    assert.equal(noBidsTerminal?.acceptedBidCount, 0)
    assert.equal(noBidsTerminal?.canClose, false)
    assert.equal(noBidsTerminal?.canEvaluate, false)
    assert.match(
      noBidsTerminal?.evaluationBlockReason ?? '',
      /NO_BIDS.*0 accepted bids/i,
    )
  })

  it('prevents evaluation in evaluationEngine unless closureState is CLOSED', () => {
    const quotes = INITIAL_MOCK_QUOTATIONS.filter(
      (q) => q.tenderId === FT001.id,
    ).map((q) => ({ ...q, isSealedPreDeadline: false }))

    for (const incompleteState of [
      'NOT_READY',
      'READY',
      'PENDING',
      'RECONCILIATION_REQUIRED',
      'NO_BIDS',
      'INCONSISTENT',
    ] as const) {
      const blockedEval = evaluateTenderSubmissions({
        tender: {
          ...FT001,
          status: 'Closed',
          closureState: incompleteState,
          progress: { ...FT001.progress, submissionClosed: true },
        },
        quotations: quotes,
        analysisRecords: INITIAL_MOCK_ANALYSIS_RESULTS,
        verificationRequirements: INITIAL_VERIFICATION_REQUIREMENTS,
        integrityRecords: INITIAL_INTEGRITY_RECORDS,
        auditTrail: [],
        reviewerIdentity: 'Test Buyer',
      })
      assert.equal(blockedEval.isPreDeadlineLocked, true)
      assert.equal(blockedEval.readiness.submissionClosed, false)
    }
  })

  it('keeps real closure disabled when VITE_ENABLE_TENDER_CLOSURE=false and enforces owning buyer & 7 states when enabled', () => {
    const integrationTender: Tender = {
      ...FT001,
      id: 'tender-uuid-close-001',
      buyerOrganizationId: 'buyer-org-001',
      ruleVersion: 3,
      ruleCommitment: `0x${'a'.repeat(64)}`,
      frozenBidSet: null,
    }

    // 1. Flag disabled (default): cannot close, no fabricated count or frozen commitment
    const disabledSummary = evaluateTenderClosureSummary({
      tender: integrationTender,
      quotations: INITIAL_MOCK_QUOTATIONS,
      closureFlagEnabled: false,
      isIntegrationMode: true,
      activeRole: 'buyer',
      activeOrganizationId: 'buyer-org-001',
    })
    assert.equal(disabledSummary?.isSimulated, false)
    assert.equal(disabledSummary?.isEndpointEnabled, false)
    assert.equal(disabledSummary?.canClose, false)
    assert.equal(disabledSummary?.canEvaluate, false)
    assert.equal(disabledSummary?.acceptedBidCount, null)
    assert.match(
      disabledSummary?.closureBlockReason ?? '',
      /VITE_ENABLE_TENDER_CLOSURE=false/,
    )

    // 2. Flag enabled in mocked evaluation: non-buyer or wrong org blocked
    const readyStatus: TenderClosureStatus = mapClosureStatusDtoToDomain(
      buildClosureDto({ closure_state: 'READY' }),
    )
    assert.equal(
      evaluateTenderClosureSummary({
        tender: integrationTender,
        closureStatus: readyStatus,
        closureFlagEnabled: true,
        isIntegrationMode: true,
        activeRole: 'supplier',
        activeOrganizationId: 'buyer-org-001',
      })?.canClose,
      false,
    )
    assert.equal(
      evaluateTenderClosureSummary({
        tender: integrationTender,
        closureStatus: readyStatus,
        closureFlagEnabled: true,
        isIntegrationMode: true,
        activeRole: 'buyer',
        activeOrganizationId: 'other-buyer-org',
      })?.canClose,
      false,
    )

    // 3. Owning buyer allowed for READY, PENDING, RECONCILIATION_REQUIRED
    for (const s of ['READY', 'PENDING', 'RECONCILIATION_REQUIRED'] as const) {
      const check = evaluateTenderClosureSummary({
        tender: integrationTender,
        closureStatus: mapClosureStatusDtoToDomain(
          buildClosureDto({ closure_state: s }),
        ),
        closureFlagEnabled: true,
        isIntegrationMode: true,
        activeRole: 'buyer',
        activeOrganizationId: 'buyer-org-001',
      })
      assert.equal(check?.canClose, true)
      assert.equal(check?.isRecoveryRequired, s === 'RECONCILIATION_REQUIRED')
    }

    // 4. Terminal/blocked states (NOT_READY, CLOSED, NO_BIDS, INCONSISTENT)
    for (const blocked of [
      'NOT_READY',
      'CLOSED',
      'NO_BIDS',
      'INCONSISTENT',
    ] as const) {
      const check = evaluateTenderClosureSummary({
        tender: integrationTender,
        closureStatus: mapClosureStatusDtoToDomain(
          buildClosureDto({
            closure_state: blocked,
            accepted_bid_count: blocked === 'NO_BIDS' ? 0 : null,
          }),
        ),
        closureFlagEnabled: true,
        isIntegrationMode: true,
        activeRole: 'buyer',
        activeOrganizationId: 'buyer-org-001',
      })
      assert.equal(check?.canClose, false)
    }
  })
})

describe('Tender Closure Mocked API Transport & Error Recovery', () => {
  it('calls GET /closure and POST /close with expected_rule_version, buyer headers, and 120s timeout', async () => {
    const transport = createMockClosureTransport()
    authSession.setTokens({
      access_token: 'buyer-jwt-token',
      refresh_token: 'buyer-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')

    transport.setHandler(async (req) => {
      if (
        req.method === 'GET' &&
        req.url === '/tenders/tender-uuid-close-001/closure'
      ) {
        return {
          status: 200,
          data: buildClosureDto({ closure_state: 'READY', rule_version: 3 }),
        }
      }
      return {
        status: 200,
        data: buildClosureDto({
          tender_status: 'closed',
          closure_state: 'CLOSED',
          rule_version: 3,
          frozen_bid_set: `0x${'f'.repeat(64)}`,
          accepted_bid_count: 5,
          cardano_tx_id: VALID_TX_HASH,
          confirmations: 2,
          network: 'preprod',
          explorer_url: `https://preprod.cardanoscan.io/transaction/${VALID_TX_HASH}`,
          closed_at: '2026-12-10T12:10:00+00:00',
        }),
      }
    })

    const getDto = await transport.api.getClosureStatus('tender-uuid-close-001')
    assert.equal(getDto.closure_state, 'READY')
    assert.equal(getDto.rule_version, 3)

    const closeDto = await transport.api.closeTender(
      'tender-uuid-close-001',
      mapCloseTenderRequest(getDto.rule_version),
    )
    assert.equal(closeDto.closure_state, 'CLOSED')
    assert.equal(closeDto.accepted_bid_count, 5)
    assert.equal(closeDto.cardano_tx_id, VALID_TX_HASH)

    const postReq = transport.recorded.find((r) => r.method === 'POST')
    assert.ok(postReq)
    assert.equal(postReq.url, '/tenders/tender-uuid-close-001/close')
    assert.equal(postReq.timeout, CLOSURE_REQUEST_TIMEOUT_MS)
    assert.equal(postReq.headers.authorization, 'Bearer buyer-jwt-token')
    assert.equal(postReq.headers['x-organization-id'], 'buyer-org-001')
    assert.deepEqual(postReq.data, { expected_rule_version: 3 })
  })

  it('refreshes GET /closure after timeout, 409, or 503 and never auto-retries POST /close', async () => {
    const transport = createMockClosureTransport()
    authSession.setTokens({
      access_token: 'buyer-jwt-token',
      refresh_token: 'buyer-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('buyer-org-001')

    transport.setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 503,
          data: { detail: 'Closure operation unavailable. Refresh closure status.' },
        }
      }
      return {
        status: 200,
        data: buildClosureDto({
          closure_state: 'RECONCILIATION_REQUIRED',
          accepted_bid_count: null,
          cardano_tx_id: VALID_TX_HASH,
          confirmations: 0,
        }),
      }
    })

    let errCaptured: unknown = null
    try {
      await transport.api.closeTender('tender-uuid-close-001', {
        expected_rule_version: 3,
      })
    } catch (err) {
      errCaptured = err
    }

    assert.equal(isAppApiError(errCaptured), true)
    assert.equal(shouldRefreshClosureAfterError(errCaptured), true)
    assert.equal(
      transport.recorded.filter((r) => r.method === 'POST').length,
      1,
    )

    const refreshed = mapClosureStatusDtoToDomain(
      await transport.api.getClosureStatus('tender-uuid-close-001'),
    )
    assert.equal(refreshed.closureState, 'RECONCILIATION_REQUIRED')
    assert.equal(
      transport.recorded.filter((r) => r.method === 'GET').length,
      1,
    )

    assert.equal(
      shouldRefreshClosureAfterError(
        new AppApiError({
          code: 'TIMEOUT',
          message: 'timeout',
          statusCode: null,
          retryable: true,
        }),
      ),
      true,
    )
    assert.equal(
      shouldRefreshClosureAfterError(
        new AppApiError({
          code: 'CONFLICT',
          message: 'conflict',
          statusCode: 409,
          retryable: false,
        }),
      ),
      true,
    )
    assert.equal(
      shouldRefreshClosureAfterError(
        new AppApiError({
          code: 'FORBIDDEN',
          message: 'forbidden',
          statusCode: 403,
          retryable: false,
        }),
      ),
      false,
    )
  })
})

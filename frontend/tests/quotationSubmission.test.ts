import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import {
  DEFAULT_DEMO_SETTLEMENT_TADA,
  getConfiguredSettlementTadaForTender,
  INITIAL_MOCK_ESCROWS,
} from '../src/data/mockEscrows'
import { AppApiError, isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createQuotationApi } from '../src/services/api/quotationApiCore'
import type { QuotationBidSubmissionStatus } from '../src/types/quotation'
import type {
  QuotationDetailResponseDto,
  QuotationSubmissionStatusResponseDto,
} from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import { mapQuotationDetailDtoToRecord } from '../src/utils/quotationMappers'
import {
  BID_SUBMISSION_REQUEST_TIMEOUT_MS,
  getQuotationBidSubmissionEligibility,
  isSafeHttpUrl,
  isValidCardanoTxHash,
  mapSubmissionStatusDtoToDomain,
  mapSubmitQuotationRequest,
  resolveEffectiveSubmissionRevisionToken,
  shouldRefreshSubmissionAfterError,
} from '../src/utils/quotationSubmission'
import { formatCardanoPreprodDeposit } from '../src/utils/transactionFormatters'

interface RecordedSubmitRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
  timeout?: number
}

function createMockSubmissionTransport() {
  const recorded: RecordedSubmitRequest[] = []
  let nextHandler: (
    req: RecordedSubmitRequest,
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

    const req: RecordedSubmitRequest = {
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
    api: createQuotationApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

const VALID_TX_HASH =
  'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0'

function buildOpenTender(): Tender {
  return {
    id: 'tender-uuid-sub-001',
    reference: 'FT-2026-SUB1',
    buyerOrganizationId: 'buyer-org-001',
    title: 'Hospital Ultrasound Systems',
    category: 'Medical Equipment',
    organizationName: 'National Hospital',
    department: 'Procurement',
    description: 'Supply 2 diagnostic ultrasound scanners.',
    contactPerson: 'Buyer Officer',
    contactEmail: 'buyer@example.com',
    items: [
      {
        id: 't-item-1',
        position: 0,
        name: 'Ultrasound Unit',
        description: 'Portable Doppler unit',
        quantity: 2,
        unit: 'unit',
        technicalSpecifications: 'min_probes: 2',
        requiredSpecificationsMap: { min_probes: 2 },
        minimumWarranty: '24 months',
        minWarrantyMonths: 24,
        additionalRequirements: '',
      },
    ],
    maxBudget: 1_500_000,
    budgetMinor: 150_000_000,
    currency: 'LKR',
    submissionDeadline: '2099-12-10T12:00:00Z',
    expectedDeliveryDate: '',
    deliveryLocation: 'Colombo',
    paymentTerms: 'Escrow',
    commercialConditions: '',
    eligibilityRequirements: {
      verifiedBusinessRegistration: true,
      minimumYearsExperience: 1,
      minimumWarrantyYears: 2,
      maxDeliveryDays: 21,
      requiredCertifications: [],
      supportingDocuments: [],
      financialEligibilityNote: '',
    },
    evaluationCriteria: {
      primaryMethod: 'Lowest Qualified Price',
      requireMandatoryEligibility: true,
      requireTechnicalCompliance: true,
      rulesLockedInDemo: true,
      futureWeightedScoringPreview: {
        technicalWeight: 0,
        priceWeight: 100,
        deliveryWeight: 0,
      },
    },
    status: 'Open',
    rawBackendStatus: 'published',
    ruleVersion: 2,
    ruleCommitment: `0x${'c'.repeat(64)}`,
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    quotationCount: null,
    progress: {
      draftCreated: true,
      tenderPublished: true,
      quotationsReceived: false,
      submissionClosed: false,
      evaluationCompleted: false,
      supplierAwarded: false,
      paymentSecured: false,
      deliveryCompleted: false,
    },
  }
}

function buildConfirmedDetailDto(
  overrides: Partial<QuotationDetailResponseDto> = {},
): QuotationDetailResponseDto {
  return {
    id: 'quote-uuid-sub-001',
    tender_id: 'tender-uuid-sub-001',
    supplier_organization_id: 'supplier-org-001',
    quotation_reference: 'QT-SUB-2026-01',
    supplier_name: 'MedEquip Lanka',
    currency: 'LKR',
    subtotal_minor: 120_000_000,
    tax_minor: 0,
    discount_minor: 0,
    total_price_minor: 120_000_000,
    status: 'draft',
    created_at: '2026-12-02T09:00:00.123456+00:00',
    updated_at: '2026-12-05T02:45:30.654321+05:30',
    submitted_at: null,
    confirmed_by: 'supplier-user-001',
    schema_version: '1.0',
    quotation_date: '2026-12-02',
    delivery_days: 14,
    valid_until: '2099-12-30',
    payment_terms: '30 days credit',
    submission_sequence: null,
    items: [
      {
        id: 'q-item-1',
        tender_item_id: 't-item-1',
        position: 0,
        description: 'Portable Doppler Unit',
        quantity: 2,
        unit_price_minor: 60_000_000,
        line_total_minor: 120_000_000,
        specifications: { min_probes: 2 },
        brand: 'MedScan',
        model: 'X200',
        warranty_months: 24,
      },
    ],
    ...overrides,
  }
}

function buildSubmissionStatusDto(
  overrides: Partial<QuotationSubmissionStatusResponseDto> = {},
): QuotationSubmissionStatusResponseDto {
  return {
    quotation_id: 'quote-uuid-sub-001',
    tender_id: 'tender-uuid-sub-001',
    status: 'draft',
    submission_state: 'NOT_STARTED',
    is_confirmed: true,
    deadline_passed: false,
    quotation_updated_at: '2026-12-05T02:45:30.654321+05:30',
    bid_commitment: null,
    submission_sequence: null,
    submitted_at: null,
    cardano_tx_id: null,
    confirmations: 0,
    explorer_url: null,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation Bid Submission Mapping & Eligibility', () => {
  it('preserves exact microsecond expected_updated_at string and rejects blank revisions', () => {
    const exactUpdatedAt = '2026-12-05T02:45:30.654321+05:30'
    const payload = mapSubmitQuotationRequest(exactUpdatedAt)
    assert.deepEqual(payload, { expected_updated_at: exactUpdatedAt })
    assert.throws(() => mapSubmitQuotationRequest('   '))
  })

  it('maps all documented submission states and validates tx hash and safe explorer URL', () => {
    const states = [
      'NOT_STARTED',
      'PENDING',
      'RECONCILIATION_REQUIRED',
      'ACCEPTED',
      'EXPIRED',
      'INCONSISTENT',
    ] as const

    for (const submission_state of states) {
      const mapped = mapSubmissionStatusDtoToDomain(
        buildSubmissionStatusDto({
          submission_state,
          status: submission_state === 'ACCEPTED' ? 'accepted' : 'draft',
          bid_commitment:
            submission_state === 'NOT_STARTED' ? null : `0x${'e'.repeat(64)}`,
          submission_sequence: submission_state === 'ACCEPTED' ? 3 : null,
          submitted_at:
            submission_state === 'ACCEPTED'
              ? '2026-12-10T11:20:00.123456+00:00'
              : null,
          cardano_tx_id:
            submission_state === 'ACCEPTED' ? VALID_TX_HASH : null,
          confirmations: submission_state === 'ACCEPTED' ? 4 : null,
          explorer_url:
            submission_state === 'ACCEPTED'
              ? `https://preprod.cardanoscan.io/transaction/${VALID_TX_HASH}`
              : null,
        }),
      )
      assert.equal(mapped.submissionState, submission_state)
      assert.equal(mapped.isConfirmed, true)
      assert.equal(mapped.deadlinePassed, false)
      assert.equal(
        mapped.quotationUpdatedAt,
        '2026-12-05T02:45:30.654321+05:30',
      )
      if (submission_state === 'ACCEPTED') {
        assert.equal(mapped.submissionSequence, 3)
        assert.equal(mapped.confirmations, 4)
        assert.equal(isValidCardanoTxHash(mapped.cardanoTxId), true)
        assert.equal(isSafeHttpUrl(mapped.explorerUrl), true)
      }
    }

    assert.throws(() =>
      mapSubmissionStatusDtoToDomain(
        buildSubmissionStatusDto({ quotation_updated_at: '   ' }),
      ),
    )

    assert.equal(isValidCardanoTxHash('mock-tx-hash'), false)
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false)
  })

  it('enforces disabled-by-default flag, confirmed quotation check, role/org isolation, and state restrictions', () => {
    const tender = buildOpenTender()
    const confirmedRecord = mapQuotationDetailDtoToRecord(
      buildConfirmedDetailDto(),
      tender,
    )
    const notStartedStatus = mapSubmissionStatusDtoToDomain(
      buildSubmissionStatusDto({ submission_state: 'NOT_STARTED' }),
    )

    // 1. Disabled-by-default flag blocks submission even when everything else is valid
    const flagOff = getQuotationBidSubmissionEligibility({
      featureEnabled: false,
      quotation: confirmedRecord,
      linkedTender: tender,
      submissionStatus: notStartedStatus,
      activeRole: 'supplier',
      activeOrganizationId: 'supplier-org-001',
    })
    assert.equal(flagOff.canSubmit, false)
    assert.match(flagOff.reason ?? '', /VITE_ENABLE_BID_SUBMISSION=false/)

    // 2. Demo/mock record separation
    const mockRecord = { ...confirmedRecord, isIntegrationRecord: false }
    assert.equal(
      getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: mockRecord,
        linkedTender: tender,
        submissionStatus: notStartedStatus,
        activeRole: 'supplier',
        activeOrganizationId: 'supplier-org-001',
      }).canSubmit,
      false,
    )

    // 3. Unconfirmed draft cannot submit
    const unconfirmedRecord = mapQuotationDetailDtoToRecord(
      buildConfirmedDetailDto({ confirmed_by: null }),
      tender,
    )
    const unconfirmedCheck = getQuotationBidSubmissionEligibility({
      featureEnabled: true,
      quotation: unconfirmedRecord,
      linkedTender: tender,
      submissionStatus: notStartedStatus,
      activeRole: 'supplier',
      activeOrganizationId: 'supplier-org-001',
    })
    assert.equal(unconfirmedCheck.canSubmit, false)
    assert.match(unconfirmedCheck.reason ?? '', /explicitly confirmed/i)

    // 4. Buyer role or mismatched org blocked
    assert.equal(
      getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: notStartedStatus,
        activeRole: 'buyer',
        activeOrganizationId: 'supplier-org-001',
      }).canSubmit,
      false,
    )
    assert.equal(
      getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: notStartedStatus,
        activeRole: 'supplier',
        activeOrganizationId: 'other-org',
      }).canSubmit,
      false,
    )

    // 5. Eligible confirmed quotation in NOT_STARTED, PENDING, RECONCILIATION_REQUIRED
    for (const state of [
      'NOT_STARTED',
      'PENDING',
      'RECONCILIATION_REQUIRED',
    ] as const) {
      const status: QuotationBidSubmissionStatus = {
        ...notStartedStatus,
        submissionState: state,
      }
      const check = getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: status,
        activeRole: 'supplier',
        activeOrganizationId: 'supplier-org-001',
      })
      assert.equal(check.canSubmit, true)
      assert.equal(check.isResumableState, state !== 'NOT_STARTED')
      assert.equal(
        check.isRecoveryRequired,
        state === 'RECONCILIATION_REQUIRED',
      )
      assert.equal(
        check.effectiveUpdatedAt,
        '2026-12-05T02:45:30.654321+05:30',
      )
    }

    // 5b. Authoritative backend flags: isConfirmed=false blocks submission, and deadlinePassed blocks NOT_STARTED/PENDING
    assert.equal(
      getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: { ...notStartedStatus, isConfirmed: false },
        activeRole: 'supplier',
        activeOrganizationId: 'supplier-org-001',
      }).canSubmit,
      false,
    )
    assert.equal(
      getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: { ...notStartedStatus, deadlinePassed: true },
        activeRole: 'supplier',
        activeOrganizationId: 'supplier-org-001',
      }).canSubmit,
      false,
    )

    // 5c. RECONCILIATION_REQUIRED permits explicit user-initiated recovery when isConfirmed=true
    const reconAfterDeadline = getQuotationBidSubmissionEligibility({
      featureEnabled: true,
      quotation: confirmedRecord,
      linkedTender: tender,
      submissionStatus: {
        ...notStartedStatus,
        submissionState: 'RECONCILIATION_REQUIRED',
        deadlinePassed: true,
        quotationUpdatedAt: '2026-12-10T04:15:00.999999+00:00',
      },
      activeRole: 'supplier',
      activeOrganizationId: 'supplier-org-001',
    })
    assert.equal(reconAfterDeadline.canSubmit, true)
    assert.equal(reconAfterDeadline.isRecoveryRequired, true)
    assert.equal(
      resolveEffectiveSubmissionRevisionToken(
        {
          ...notStartedStatus,
          quotationUpdatedAt: '2026-12-10T04:15:00.999999+00:00',
        },
        confirmedRecord,
      ),
      '2026-12-10T04:15:00.999999+00:00',
    )

    // 6. Terminal/blocked states prevent duplicate or invalid submission
    for (const blockedState of [
      'ACCEPTED',
      'EXPIRED',
      'INCONSISTENT',
    ] as const) {
      const status: QuotationBidSubmissionStatus = {
        ...notStartedStatus,
        submissionState: blockedState,
      }
      const blockedCheck = getQuotationBidSubmissionEligibility({
        featureEnabled: true,
        quotation: confirmedRecord,
        linkedTender: tender,
        submissionStatus: status,
        activeRole: 'supplier',
        activeOrganizationId: 'supplier-org-001',
      })
      assert.equal(blockedCheck.canSubmit, false)
    }
  })
})

describe('Quotation Bid Submission Mocked API Transport & Recovery', () => {
  it('calls GET /submission and POST /submit with exact expected_updated_at, auth headers, and 120s timeout', async () => {
    const transport = createMockSubmissionTransport()
    authSession.setTokens({
      access_token: 'supplier-jwt-token',
      refresh_token: 'supplier-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('supplier-org-001')

    const exactRevision = '2026-12-05T02:45:30.654321+05:30'
    transport.setHandler(async (req) => {
      if (req.method === 'GET' && req.url === '/quotations/quote-1/submission') {
        return {
          status: 200,
          data: buildSubmissionStatusDto({ quotation_id: 'quote-1' }),
        }
      }
      return {
        status: 200,
        data: buildSubmissionStatusDto({
          quotation_id: 'quote-1',
          status: 'accepted',
          submission_state: 'ACCEPTED',
          bid_commitment: `0x${'f'.repeat(64)}`,
          submission_sequence: 1,
          submitted_at: '2026-12-10T11:30:00.000001+00:00',
          cardano_tx_id: VALID_TX_HASH,
          confirmations: 2,
          explorer_url: `https://preprod.cardanoscan.io/transaction/${VALID_TX_HASH}`,
        }),
      }
    })

    const statusDto = await transport.api.getSubmissionStatus('quote-1')
    assert.equal(statusDto.submission_state, 'NOT_STARTED')

    const submitDto = await transport.api.submitBid('quote-1', {
      expected_updated_at: exactRevision,
    })
    assert.equal(submitDto.submission_state, 'ACCEPTED')
    assert.equal(submitDto.submission_sequence, 1)

    const postReq = transport.recorded.find((r) => r.method === 'POST')
    assert.ok(postReq)
    assert.equal(postReq.url, '/quotations/quote-1/submit')
    assert.equal(postReq.timeout, BID_SUBMISSION_REQUEST_TIMEOUT_MS)
    assert.equal(postReq.headers.authorization, 'Bearer supplier-jwt-token')
    assert.equal(postReq.headers['x-organization-id'], 'supplier-org-001')
    assert.deepEqual(postReq.data, { expected_updated_at: exactRevision })
  })

  it('identifies timeout/uncertain errors cleanly and never auto-retries POST /submit while allowing GET recovery', async () => {
    const transport = createMockSubmissionTransport()
    authSession.setTokens({
      access_token: 'supplier-jwt-token',
      refresh_token: 'supplier-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('supplier-org-001')

    transport.setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 503,
          data: { detail: 'Submission outcome uncertain. Refresh submission status.' },
        }
      }
      return {
        status: 200,
        data: buildSubmissionStatusDto({
          quotation_id: 'quote-1',
          submission_state: 'RECONCILIATION_REQUIRED',
          bid_commitment: `0x${'a'.repeat(64)}`,
          cardano_tx_id: VALID_TX_HASH,
          confirmations: 0,
        }),
      }
    })

    let capturedError: unknown = null
    try {
      await transport.api.submitBid('quote-1', {
        expected_updated_at: '2026-12-05T02:45:30.654321+05:30',
      })
    } catch (err) {
      capturedError = err
    }

    assert.equal(isAppApiError(capturedError), true)
    assert.equal(shouldRefreshSubmissionAfterError(capturedError), true)

    // Verify POST was sent strictly once (never auto-retried)
    assert.equal(
      transport.recorded.filter((r) => r.method === 'POST').length,
      1,
    )

    // Follow-up GET refresh reveals RECONCILIATION_REQUIRED
    const refreshed = mapSubmissionStatusDtoToDomain(
      await transport.api.getSubmissionStatus('quote-1'),
    )
    assert.equal(refreshed.submissionState, 'RECONCILIATION_REQUIRED')
    assert.equal(
      transport.recorded.filter((r) => r.method === 'GET').length,
      1,
    )

    // Verify error classification helper across timeout/network/conflict/validation
    assert.equal(
      shouldRefreshSubmissionAfterError(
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
      shouldRefreshSubmissionAfterError(
        new AppApiError({
          code: 'NETWORK_ERROR',
          message: 'network error',
          statusCode: null,
          retryable: true,
        }),
      ),
      true,
    )
    assert.equal(
      shouldRefreshSubmissionAfterError(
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
      shouldRefreshSubmissionAfterError(
        new AppApiError({
          code: 'FORBIDDEN',
          message: 'forbidden',
          statusCode: 403,
          retryable: false,
        }),
      ),
      false,
    )
    assert.equal(
      shouldRefreshSubmissionAfterError(
        new AppApiError({
          code: 'VALIDATION_ERROR',
          message: 'invalid',
          statusCode: 422,
          retryable: false,
        }),
      ),
      false,
    )
  })
})

describe('Demo Escrow 5 ADA Cardano Preprod Separation', () => {
  it('sets demo escrow deposits to 5 ADA on Cardano Preprod strictly separate from LKR procurement value', () => {
    assert.equal(DEFAULT_DEMO_SETTLEMENT_TADA, 5)
    assert.equal(getConfiguredSettlementTadaForTender('FT-2026-001'), 5)
    assert.equal(getConfiguredSettlementTadaForTender('FT-2026-004'), 5)
    assert.equal(INITIAL_MOCK_ESCROWS[0].settlementAmountTada, 5)
    assert.equal(INITIAL_MOCK_ESCROWS[0].contractAmountLkr, 910_000)
    assert.equal(
      formatCardanoPreprodDeposit(INITIAL_MOCK_ESCROWS[0].settlementAmountTada),
      '5 ADA on Cardano Preprod',
    )
  })
})

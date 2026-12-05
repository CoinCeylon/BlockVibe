import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import {
  assertSupplierQuotationAccess,
  createQuotationApi,
} from '../src/services/api/quotationApiCore'
import type {
  QuotationDetailResponseDto,
  QuotationSummaryResponseDto,
} from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import { extractAuthErrorMessage } from '../src/utils/authErrors'
import {
  formatNullableDateOnly,
  formatNullableDeliveryDays,
  formatNullableIsoTimestamp,
  formatNullableMinorLkr,
  formatNullableText,
  formatQuotationSummaryTotal,
  isTenderEligibleForQuotationDraft,
  mapBackendQuotationStatus,
  mapCreateQuotationDraftRequest,
  mapQuotationDetailDtoToRecord,
  mapQuotationSummaryDtoToRecord,
} from '../src/utils/quotationMappers'

interface RecordedQuotationRequest {
  method: string
  url: string
  params?: Record<string, unknown>
  headers: Record<string, string>
  data: unknown
}

function createMockQuotationClient(
  handler: (
    req: RecordedQuotationRequest,
    rawConfig: InternalAxiosRequestConfig,
  ) => Promise<{ status: number; data: unknown }>,
) {
  const recorded: RecordedQuotationRequest[] = []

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

    const req: RecordedQuotationRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      params: config.params as Record<string, unknown> | undefined,
      headers: headersRecord,
      data: parsedData,
    }
    recorded.push(req)

    const res = await handler(req, config)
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
    defaultTimeoutMs: 5000,
    adapter,
  })
  client.registerTokenRefreshHandler(async () => {
    authSession.setTokens({
      access_token: 'refreshed-access-token',
      refresh_token: 'refreshed-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    return true
  })

  return {
    api: createQuotationApi(client),
    recorded,
  }
}

function makeSummaryDto(
  overrides: Partial<QuotationSummaryResponseDto> = {},
): QuotationSummaryResponseDto {
  return {
    id: '22222222-2222-2222-2222-222222222222',
    tender_id: '11111111-1111-1111-1111-111111111111',
    supplier_organization_id: '33333333-3333-3333-3333-333333333333',
    quotation_reference: 'QTN-2026-0001',
    supplier_name: 'LankaTech Solutions Pvt Ltd',
    currency: 'LKR',
    total_price_minor: null,
    status: 'draft',
    created_at: '2026-12-01T08:00:00Z',
    updated_at: '2026-12-01T08:05:00Z',
    submitted_at: null,
    ...overrides,
  }
}

function makeDetailDto(
  overrides: Partial<QuotationDetailResponseDto> = {},
): QuotationDetailResponseDto {
  return {
    ...makeSummaryDto(),
    schema_version: '1',
    quotation_date: null,
    subtotal_minor: null,
    tax_minor: null,
    discount_minor: null,
    delivery_days: null,
    valid_until: null,
    payment_terms: null,
    submission_sequence: null,
    items: [],
    ...overrides,
  }
}

function makeTender(overrides: Partial<Tender> = {}): Tender {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'FT-2026-0001',
    title: 'Hospital Server Upgrade',
    description: 'Enterprise rack servers',
    category: 'IT Equipment',
    department: 'Ministry of Health',
    organizationName: 'National Hospital',
    contactPerson: 'Kamal Silva',
    contactEmail: 'buyer@example.com',
    maxBudget: 15000000,
    currency: 'LKR',
    submissionDeadline: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    expectedDeliveryDate: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    deliveryLocation: 'Colombo 07',
    paymentTerms: 'Net 30',
    commercialConditions: 'Standard procurement conditions',
    status: 'Open',
    ruleCommitment: '0xabc123rulecommitment',
    items: [],
    eligibilityRequirements: {
      verifiedBusinessRegistration: true,
      minimumYearsExperience: 2,
      minimumWarrantyYears: 1,
      maxDeliveryDays: 30,
      requiredCertifications: [],
      supportingDocuments: [],
      financialEligibilityNote: '',
    },
    evaluationCriteria: {
      primaryMethod: 'Lowest Qualified Price',
      requireMandatoryEligibility: true,
      requireTechnicalCompliance: true,
      rulesLockedInDemo: false,
      futureWeightedScoringPreview: {
        technicalWeight: 0,
        priceWeight: 100,
        deliveryWeight: 0,
      },
    },
    quotationCount: 0,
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
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation Mappers & Nullable Display Safety', () => {
  it('maps create draft request strictly to snake_case tender_id', () => {
    const req = mapCreateQuotationDraftRequest(
      '11111111-1111-1111-1111-111111111111',
    )
    assert.deepEqual(req, {
      tender_id: '11111111-1111-1111-1111-111111111111',
    })
  })

  it('maps backend quotation statuses cleanly', () => {
    assert.equal(mapBackendQuotationStatus('draft'), 'Draft')
    assert.equal(mapBackendQuotationStatus('accepted'), 'Accepted')
    assert.equal(mapBackendQuotationStatus('cancelled'), 'Cancelled')
  })

  it('preserves nullable summary pricing and timestamps without coercing null to zero', () => {
    const record = mapQuotationSummaryDtoToRecord(makeSummaryDto())
    assert.equal(record.isIntegrationRecord, true)
    assert.equal(record.isSummaryOnly, true)
    assert.equal(record.status, 'Draft')
    assert.equal(record.nullablePricing?.totalPriceMinor, null)
    assert.equal(record.submittedAt, '')
    assert.equal(formatQuotationSummaryTotal(record), 'Not provided')
    assert.equal(formatNullableIsoTimestamp(record.submittedAt, 'Not submitted'), 'Not submitted')
  })

  it('formats nullable LKR minor units and nullable detail fields safely', () => {
    assert.equal(formatNullableMinorLkr(null), 'Not provided')
    assert.equal(formatNullableMinorLkr(undefined), 'Not provided')
    assert.equal(formatNullableMinorLkr(250000), 'LKR 2,500')
    assert.equal(formatNullableMinorLkr(0), 'LKR 0')

    assert.equal(formatNullableDeliveryDays(null), 'Not specified')
    assert.equal(formatNullableDeliveryDays(14), '14 days')
    assert.equal(formatNullableDateOnly(null), 'Not set')
    assert.equal(formatNullableDateOnly('2026-12-20').includes('Invalid'), false)
    assert.equal(formatNullableText(null), 'Not provided')
    assert.equal(formatNullableText('   '), 'Not provided')
    assert.equal(formatNullableIsoTimestamp('bad-date', 'Not submitted'), 'Not submitted')
  })

  it('maps QuotationDetailResponseDto with empty items and populated items cleanly', () => {
    const emptyDetail = mapQuotationDetailDtoToRecord(makeDetailDto())
    assert.equal(emptyDetail.isSummaryOnly, false)
    assert.equal(emptyDetail.backendItems?.length, 0)
    assert.equal(emptyDetail.nullableDeliveryDays, null)
    assert.equal(emptyDetail.nullablePaymentTerms, null)
    assert.equal(emptyDetail.submissionSequence, null)
    assert.equal(emptyDetail.schemaVersion, '1')

    const populatedDetail = mapQuotationDetailDtoToRecord(
      makeDetailDto({
        status: 'accepted',
        quotation_date: '2026-12-02',
        subtotal_minor: 100000,
        tax_minor: 15000,
        discount_minor: 5000,
        total_price_minor: 110000,
        delivery_days: 21,
        valid_until: '2027-01-15',
        payment_terms: 'Net 30 on Verified Delivery',
        submission_sequence: 3,
        submitted_at: '2026-12-02T10:30:00Z',
        items: [
          {
            id: '44444444-4444-4444-4444-444444444444',
            tender_item_id: '55555555-5555-5555-5555-555555555555',
            position: 0,
            description: 'Rack Server R750',
            quantity: 2,
            unit_price_minor: 50000,
            line_total_minor: 100000,
            specifications: { memory: '64GB ECC RAM' },
            brand: 'Dell',
            model: 'PowerEdge R750',
            warranty_months: 36,
          },
        ],
      }),
    )
    assert.equal(populatedDetail.status, 'Accepted')
    assert.equal(formatQuotationSummaryTotal(populatedDetail), 'LKR 1,100')
    assert.equal(populatedDetail.nullablePricing?.taxMinor, 15000)
    assert.equal(populatedDetail.backendItems?.length, 1)
    assert.equal(populatedDetail.submissionSequence, 3)
  })

  it('enforces tender eligibility rules for quotation draft creation', () => {
    assert.equal(isTenderEligibleForQuotationDraft(null).eligible, false)
    assert.equal(
      isTenderEligibleForQuotationDraft(makeTender({ status: 'Draft' })).eligible,
      false,
    )
    assert.equal(
      isTenderEligibleForQuotationDraft(makeTender({ ruleCommitment: '' })).eligible,
      false,
    )
    assert.equal(
      isTenderEligibleForQuotationDraft(
        makeTender({ submissionDeadline: '2020-01-01T00:00:00Z' }),
      ).eligible,
      false,
    )
    assert.equal(isTenderEligibleForQuotationDraft(makeTender()).eligible, true)
  })
})

describe('Quotation API Transport & Security Boundaries', () => {
  it('enforces supplier role and active organization before calling quotation endpoints', () => {
    authSession.setActiveOrganizationId('org-buyer-1')
    assert.throws(
      () => assertSupplierQuotationAccess('buyer', 'org-buyer-1'),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.throws(
      () => assertSupplierQuotationAccess('auditor', 'org-aud-1'),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    authSession.clearSession()
    assert.throws(
      () => assertSupplierQuotationAccess('supplier', null),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.equal(
      assertSupplierQuotationAccess('supplier', 'org-sup-1'),
      'org-sup-1',
    )
  })

  it('sends Authorization and X-Organization-ID headers for GET /quotations with clamped limit/offset', async () => {
    authSession.setTokens({
      access_token: 'sup-access-token',
      refresh_token: 'sup-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('33333333-3333-3333-3333-333333333333')

    const { api, recorded } = createMockQuotationClient(async () => ({
      status: 200,
      data: [makeSummaryDto()],
    }))

    const list = await api.listQuotations({ limit: 500, offset: -10 })
    assert.equal(list.length, 1)
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, '/quotations')
    assert.deepEqual(recorded[0].params, { limit: 100, offset: 0 })
    assert.equal(recorded[0].headers['authorization'], 'Bearer sup-access-token')
    assert.equal(
      recorded[0].headers['x-organization-id'],
      '33333333-3333-3333-3333-333333333333',
    )
  })

  it('retrieves quotation detail by ID and creates quotation drafts via POST /quotations', async () => {
    authSession.setTokens({
      access_token: 'sup-access-token',
      refresh_token: 'sup-refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('33333333-3333-3333-3333-333333333333')

    const { api, recorded } = createMockQuotationClient(async (req) => {
      if (req.method === 'POST') {
        return { status: 201, data: makeDetailDto() }
      }
      return { status: 200, data: makeDetailDto() }
    })

    const created = await api.createDraft({
      tender_id: '11111111-1111-1111-1111-111111111111',
    })
    assert.equal(created.quotation_reference, 'QTN-2026-0001')
    assert.equal(recorded[0].method, 'POST')
    assert.equal(recorded[0].url, '/quotations')
    assert.deepEqual(recorded[0].data, {
      tender_id: '11111111-1111-1111-1111-111111111111',
    })

    const detail = await api.getQuotationById(created.id)
    assert.equal(detail.id, created.id)
    assert.equal(recorded[1].method, 'GET')
    assert.equal(recorded[1].url, `/quotations/${created.id}`)
  })

  it('refreshes expired token on 401 and retries read request once, while preserving session on 403 and avoiding POST retry on 409', async () => {
    authSession.setTokens({
      access_token: 'expired-token',
      refresh_token: 'valid-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('33333333-3333-3333-3333-333333333333')

    let attempts = 0
    const { api } = createMockQuotationClient(async (req) => {
      attempts += 1
      if (req.method === 'GET' && req.url === '/quotations' && attempts === 1) {
        return { status: 401, data: { detail: 'Token expired' } }
      }
      if (req.method === 'GET' && req.url === '/quotations') {
        return { status: 200, data: [] }
      }
      if (req.method === 'POST' && req.url === '/quotations') {
        return {
          status: 409,
          data: { detail: 'A quotation draft already exists for this tender.' },
        }
      }
      if (req.method === 'GET' && req.url.startsWith('/quotations/missing')) {
        return { status: 404, data: { detail: 'Quotation not found' } }
      }
      return {
        status: 403,
        data: { detail: 'Only supplier memberships may access quotations.' },
      }
    })

    const emptyList = await api.listQuotations()
    assert.deepEqual(emptyList, [])
    assert.equal(attempts, 2)
    assert.equal(authSession.getAccessToken(), 'refreshed-access-token')

    const attemptsBefore409 = attempts
    await assert.rejects(
      () => api.createDraft({ tender_id: '11111111-1111-1111-1111-111111111111' }),
      (err: unknown) =>
        isAppApiError(err) &&
        err.details.statusCode === 409 &&
        extractAuthErrorMessage(err, 'fallback').includes('already exists'),
    )
    assert.equal(attempts, attemptsBefore409 + 1)

    await assert.rejects(
      () => api.getQuotationById('missing-id'),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 404,
    )

    await assert.rejects(
      () => api.getQuotationById('forbidden-id'),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.equal(authSession.getAccessToken(), 'refreshed-access-token')
  })

  it('notifies listeners when session clears or organization changes so cached quotation state resets', () => {
    let clearedCount = 0
    const orgChangeEvents: Array<string | null> = []

    const unsubClear = authSession.subscribeSessionCleared(() => {
      clearedCount += 1
    })
    const unsubOrg = authSession.subscribeOrganizationChanged((orgId) => {
      orgChangeEvents.push(orgId)
    })

    authSession.setActiveOrganizationId('org-sup-a')
    authSession.setActiveOrganizationId('org-sup-b')
    authSession.clearSession()

    unsubClear()
    unsubOrg()

    assert.equal(clearedCount, 1)
    assert.deepEqual(orgChangeEvents, ['org-sup-a', 'org-sup-b', null])
  })
})

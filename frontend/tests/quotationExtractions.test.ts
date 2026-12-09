import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createQuotationApi } from '../src/services/api/quotationApiCore'
import type { IntegrationQuotationEditDraft } from '../src/types/quotation'
import type {
  ExtractionAttemptResponseDto,
  QuotationDetailResponseDto,
} from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import { resolveQuotationPatchConflict } from '../src/utils/quotationConflict'
import {
  EXTRACTION_REQUEST_TIMEOUT_MS,
  getDocumentExtractionEligibility,
  mapExtractionAttemptDtoToRecord,
  mapExtractionStartRequest,
  MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT,
  mergeExtractionResultIntoDraft,
} from '../src/utils/quotationExtraction'
import {
  mapQuotationDetailDtoToRecord,
  mapQuotationRecordToEditDraft,
} from '../src/utils/quotationMappers'

interface RecordedExtractRequest {
  method: string
  url: string
  timeout: number | undefined
  headers: Record<string, string>
  data: unknown
}

function createMockExtractionTransport() {
  const recorded: RecordedExtractRequest[] = []
  let nextHandler: (
    req: RecordedExtractRequest,
    rawConfig: InternalAxiosRequestConfig,
  ) => Promise<{ status: number; data: unknown }> = async () => ({
    status: 200,
    data: [],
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

    const req: RecordedExtractRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      timeout: config.timeout,
      headers: headersRecord,
      data: parsedData,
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
    setHandler(
      fn: (
        req: RecordedExtractRequest,
        rawConfig: InternalAxiosRequestConfig,
      ) => Promise<{ status: number; data: unknown }>,
    ) {
      nextHandler = fn
    },
  }
}

const TENDER_ID = '11111111-1111-1111-1111-111111111111'
const QUOTATION_ID = '22222222-2222-2222-2222-222222222222'
const SUPPLIER_ORG_ID = '33333333-3333-3333-3333-333333333333'
const DOC_ID = '77777777-7777-7777-7777-777777777777'
const EXTRACT_ID = '99999999-9999-9999-9999-999999999999'
const EXACT_UPDATED_AT = '2026-12-09T18:10:00.123456+00:00'

function makeDetailDto(
  overrides: Partial<QuotationDetailResponseDto> = {},
): QuotationDetailResponseDto {
  return {
    id: QUOTATION_ID,
    tender_id: TENDER_ID,
    supplier_organization_id: SUPPLIER_ORG_ID,
    quotation_reference: 'QTN-2026-0001',
    supplier_name: 'LankaTech Solutions',
    currency: 'LKR',
    total_price_minor: null,
    status: 'draft',
    created_at: '2026-12-01T08:00:00.000000+00:00',
    updated_at: EXACT_UPDATED_AT,
    submitted_at: null,
    confirmed_by: null,
    schema_version: '1.0',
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

function makeOpenAnchoredTender(): Tender {
  return {
    id: TENDER_ID,
    reference: 'FT-2026-0001',
    title: 'Hospital Server Upgrade',
    description: 'Supply enterprise servers.',
    category: 'IT Equipment',
    department: 'Health IT',
    organizationName: 'Colombo General',
    contactPerson: 'Nadia Perera',
    contactEmail: 'buyer@example.com',
    maxBudget: 5000000,
    currency: 'LKR',
    submissionDeadline: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    expectedDeliveryDate: new Date(Date.now() + 20 * 86_400_000).toISOString(),
    deliveryLocation: 'Colombo',
    paymentTerms: 'Net 30',
    commercialConditions: 'Standard',
    status: 'Open',
    ruleCommitment: '0xrulecommitmenthash01',
    items: [],
    eligibilityRequirements: {
      verifiedBusinessRegistration: true,
      minimumYearsExperience: 1,
      minimumWarrantyYears: 2,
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
  }
}

function makeAttemptDto(
  overrides: Partial<ExtractionAttemptResponseDto> = {},
): ExtractionAttemptResponseDto {
  return {
    extraction_id: EXTRACT_ID,
    document_id: DOC_ID,
    quotation_id: QUOTATION_ID,
    extraction_status: 'extracted',
    review_status: 'pending',
    result: {
      schema_version: '1.0',
      quotation_id: QUOTATION_ID,
      tender_id: TENDER_ID,
      supplier_name: 'Demo Supplier 017',
      quotation_reference: 'QT-017',
      quotation_date: '2026-12-01',
      currency: 'LKR',
      items: [
        {
          description: 'Desktop computer',
          quantity: 50,
          unit_price_minor: 15350000,
          line_total_minor: 767500000,
          specifications: { ram_gb: 16 },
          brand: 'Lenovo',
          model: 'Synthetic-017',
          warranty_months: 36,
        },
      ],
      subtotal_minor: 767500000,
      tax_minor: 0,
      discount_minor: 0,
      total_price_minor: 767500000,
      delivery_days: 9,
      valid_until: '2026-12-31',
      payment_terms: 'Payment upon confirmed delivery',
      extraction_confidence: 0.94,
      validation_errors: [],
      extraction_status: 'extracted',
    },
    processing_time_ms: 1840,
    error_code: null,
    completed_at: '2026-12-09T18:11:00.000000+00:00',
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation AI Extraction Mappers, Attempt Limits & Supplier Review', () => {
  it('builds strictly scoped ExtractionStartRequest with exact expected_updated_at string', () => {
    const req = mapExtractionStartRequest(EXACT_UPDATED_AT)
    assert.deepEqual(req, { expected_updated_at: EXACT_UPDATED_AT })
    assert.throws(() => mapExtractionStartRequest(''))
  })

  it('maps processing, extracted, needs_review, and failed extraction states with nullable results and warnings', () => {
    const processing = mapExtractionAttemptDtoToRecord(
      makeAttemptDto({
        extraction_status: 'processing',
        result: null,
        processing_time_ms: null,
        completed_at: null,
      }),
    )
    assert.equal(processing.extractionStatus, 'processing')
    assert.equal(processing.result, null)

    const needsReview = mapExtractionAttemptDtoToRecord(
      makeAttemptDto({
        extraction_status: 'needs_review',
        result: {
          schema_version: '1.0',
          quotation_id: QUOTATION_ID,
          tender_id: TENDER_ID,
          supplier_name: 'Demo Supplier 017',
          quotation_reference: null,
          quotation_date: '2026-12-01',
          currency: 'LKR',
          items: [],
          subtotal_minor: 767500000,
          tax_minor: null,
          discount_minor: 0,
          total_price_minor: 767600000,
          delivery_days: null,
          valid_until: '2026-12-31',
          payment_terms: null,
          extraction_confidence: null,
          validation_errors: [
            {
              field: 'total_price_minor',
              code: 'TOTAL_MISMATCH',
              message: 'Printed total differs from subtotal.',
            },
          ],
          extraction_status: 'needs_review',
        },
      }),
    )
    assert.equal(needsReview.extractionStatus, 'needs_review')
    assert.equal(needsReview.result?.extractionConfidence, null)
    assert.equal(needsReview.result?.validationWarnings.length, 1)
    assert.ok(needsReview.result?.missingFields.includes('Quotation Reference'))
    assert.ok(needsReview.result?.missingFields.includes('Tax'))
    assert.ok(needsReview.result?.missingFields.includes('Payment Terms'))

    const failed = mapExtractionAttemptDtoToRecord(
      makeAttemptDto({
        extraction_status: 'failed',
        result: null,
        error_code: 'AI_TRANSPORT_FAILED',
      }),
    )
    assert.equal(failed.extractionStatus, 'failed')
    assert.equal(failed.errorCode, 'AI_TRANSPORT_FAILED')
    assert.equal(failed.result, null)
  })

  it('enforces max 3 attempts, failure-only retries, confirmed_by lock, and processing/completed blocks', () => {
    const editableQuotation = mapQuotationDetailDtoToRecord(
      makeDetailDto(),
      makeOpenAnchoredTender(),
    )
    const tender = makeOpenAnchoredTender()
    const failedAttempt = mapExtractionAttemptDtoToRecord(
      makeAttemptDto({ extraction_status: 'failed', result: null, error_code: 'AI_TRANSPORT_FAILED' }),
    )

    // 0 attempts -> allowed
    const first = getDocumentExtractionEligibility({
      quotation: editableQuotation,
      linkedTender: tender,
      attempts: [],
      activeRole: 'supplier',
      activeOrganizationId: SUPPLIER_ORG_ID,
    })
    assert.equal(first.canExtract, true)
    assert.equal(first.remainingAttempts, 3)

    // 1 failed attempt -> retry allowed
    const second = getDocumentExtractionEligibility({
      quotation: editableQuotation,
      linkedTender: tender,
      attempts: [failedAttempt],
      activeRole: 'supplier',
      activeOrganizationId: SUPPLIER_ORG_ID,
    })
    assert.equal(second.canExtract, true)
    assert.equal(second.isRetryAfterFailure, true)
    assert.equal(second.remainingAttempts, 2)

    // 3 failed attempts -> blocked
    assert.equal(MAX_EXTRACTION_ATTEMPTS_PER_DOCUMENT, 3)
    const maxed = getDocumentExtractionEligibility({
      quotation: editableQuotation,
      linkedTender: tender,
      attempts: [failedAttempt, failedAttempt, failedAttempt],
      activeRole: 'supplier',
      activeOrganizationId: SUPPLIER_ORG_ID,
    })
    assert.equal(maxed.canExtract, false)
    assert.equal(maxed.remainingAttempts, 0)

    // Processing or completed -> blocked
    const completed = getDocumentExtractionEligibility({
      quotation: editableQuotation,
      linkedTender: tender,
      attempts: [mapExtractionAttemptDtoToRecord(makeAttemptDto())],
      activeRole: 'supplier',
      activeOrganizationId: SUPPLIER_ORG_ID,
    })
    assert.equal(completed.canExtract, false)

    // Confirmed quotation -> blocked
    const confirmedQuotation = mapQuotationDetailDtoToRecord(
      makeDetailDto({ confirmed_by: '88888888-8888-8888-8888-888888888888' }),
      tender,
    )
    assert.equal(
      getDocumentExtractionEligibility({
        quotation: confirmedQuotation,
        linkedTender: tender,
        attempts: [],
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
      }).canExtract,
      false,
    )
  })

  it('merges reviewed AI extraction results into local draft without changing expectedUpdatedAt or persistedItemCount', () => {
    const initialDraft: IntegrationQuotationEditDraft = {
      ...mapQuotationRecordToEditDraft(
        mapQuotationDetailDtoToRecord(
          makeDetailDto({
            items: [
              {
                id: 'saved-item-1',
                tender_item_id: 'tender-item-1',
                position: 1,
                description: 'Saved Description',
                quantity: 10,
                unit_price_minor: null,
                line_total_minor: null,
                specifications: {},
                brand: null,
                model: null,
                warranty_months: null,
              },
            ],
          }),
          makeOpenAnchoredTender(),
        ),
      ),
    }

    const attempt = mapExtractionAttemptDtoToRecord(makeAttemptDto())
    const merged = mergeExtractionResultIntoDraft(initialDraft, attempt.result!)

    assert.equal(merged.expectedUpdatedAt, EXACT_UPDATED_AT)
    assert.equal(merged.persistedItemCount, 1)
    assert.equal(merged.supplierName, 'Demo Supplier 017')
    assert.equal(merged.quotationReference, 'QT-017')
    assert.equal(merged.taxRupees, '0')
    assert.equal(merged.discountRupees, '0')
    assert.equal(merged.totalPriceRupees, '7675000')
    assert.equal(merged.items[0].existingServerItemId, 'saved-item-1')
    assert.equal(merged.items[0].tenderItemId, 'tender-item-1')
    assert.equal(merged.items[0].quantity, '50')
    assert.equal(merged.items[0].unitPriceRupees, '153500')
  })
})

describe('Quotation AI Extraction API Transport & Error Handling', () => {
  it('calls POST .../extract with long timeout, Bearer + X-Organization-ID, exact expected_updated_at, and GET .../extractions', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const transport = createMockExtractionTransport()
    transport.setHandler(async (req) => {
      if (req.method === 'POST') {
        return { status: 200, data: makeAttemptDto() }
      }
      return { status: 200, data: [makeAttemptDto()] }
    })

    const created = await transport.api.extractDocument(QUOTATION_ID, DOC_ID, {
      expected_updated_at: EXACT_UPDATED_AT,
    })
    assert.equal(created.extraction_status, 'extracted')
    assert.equal(transport.recorded[0].method, 'POST')
    assert.equal(
      transport.recorded[0].url,
      `/quotations/${QUOTATION_ID}/documents/${DOC_ID}/extract`,
    )
    assert.equal(transport.recorded[0].timeout, EXTRACTION_REQUEST_TIMEOUT_MS)
    assert.equal(transport.recorded[0].headers['authorization'], 'Bearer sup-token')
    assert.equal(
      transport.recorded[0].headers['x-organization-id'],
      SUPPLIER_ORG_ID,
    )
    assert.deepEqual(transport.recorded[0].data, {
      expected_updated_at: EXACT_UPDATED_AT,
    })

    const history = await transport.api.listDocumentExtractions(
      QUOTATION_ID,
      DOC_ID,
    )
    assert.equal(history.length, 1)
    assert.equal(transport.recorded[1].method, 'GET')
    assert.equal(
      transport.recorded[1].url,
      `/quotations/${QUOTATION_ID}/documents/${DOC_ID}/extractions`,
    )
  })

  it('handles 401/403/404/409/422/503 extraction errors cleanly without auto-retry and refreshes latest quotation on 409', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const transport = createMockExtractionTransport()
    transport.setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 409,
          data: { detail: 'Quotation changed. Reload before extraction.' },
        }
      }
      return {
        status: 200,
        data: makeDetailDto({
          updated_at: '2026-12-09T18:15:00.654321+00:00',
        }),
      }
    })

    let conflictErr: unknown = null
    try {
      await transport.api.extractDocument(QUOTATION_ID, DOC_ID, {
        expected_updated_at: EXACT_UPDATED_AT,
      })
    } catch (err) {
      conflictErr = err
    }

    assert.ok(isAppApiError(conflictErr) && conflictErr.details.statusCode === 409)
    const resolution = await resolveQuotationPatchConflict({
      error: conflictErr,
      fetchLatest: async () =>
        mapQuotationDetailDtoToRecord(
          await transport.api.getQuotationById(QUOTATION_ID),
        ),
    })
    assert.equal(resolution.kind, 'stale_revision')
    assert.equal(
      transport.recorded.filter((r) => r.method === 'POST').length,
      1,
    )

    for (const [status, detail] of [
      [403, 'Insufficient supplier permission'],
      [404, 'Document not found'],
      [422, 'Timezone-aware quotation revision required.'],
      [503, 'AI extraction service is not configured.'],
    ] as const) {
      transport.setHandler(async () => ({ status, data: { detail } }))
      await assert.rejects(
        () =>
          transport.api.extractDocument(QUOTATION_ID, DOC_ID, {
            expected_updated_at: EXACT_UPDATED_AT,
          }),
        (err: unknown) =>
          isAppApiError(err) &&
          err.details.statusCode === status &&
          err.message === detail,
      )
    }

    // 403/404/422/503 must never clear in-memory session tokens
    assert.equal(authSession.getAccessToken(), 'sup-token')

    transport.setHandler(async () => ({
      status: 401,
      data: { detail: 'Not authenticated' },
    }))
    await assert.rejects(
      () =>
        transport.api.extractDocument(QUOTATION_ID, DOC_ID, {
          expected_updated_at: EXACT_UPDATED_AT,
        }),
      (err: unknown) =>
        isAppApiError(err) &&
        err.details.statusCode === 401 &&
        err.message === 'Not authenticated',
    )
    assert.equal(authSession.getAccessToken(), null)
  })
})

import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createQuotationApi } from '../src/services/api/quotationApiCore'
import type {
  QuotationDetailResponseDto,
  QuotationDocumentResponseDto,
  QuotationDocumentUploadResponseDto,
} from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import { resolveQuotationPatchConflict } from '../src/utils/quotationConflict'
import {
  buildQuotationDocumentUploadFormData,
  hasValidPdfSignatureBytes,
  MAX_QUOTATION_DOCUMENTS,
  MAX_QUOTATION_PDF_BYTES,
  validateQuotationPdfSelection,
  validateQuotationPdfSignature,
} from '../src/utils/quotationDocumentValidation'
import {
  getIntegrationQuotationDocumentUploadEligibility,
  getIntegrationQuotationEditEligibility,
  mapQuotationDetailDtoToRecord,
  mapQuotationDocumentDtoToRecord,
} from '../src/utils/quotationMappers'

interface RecordedDocRequest {
  method: string
  url: string
  headers: Record<string, string>
  hasExplicitContentTypeHeader: boolean
  data: unknown
}

function createMockDocumentTransport() {
  const recorded: RecordedDocRequest[] = []
  let preTransformHasContentType = false
  let nextHandler: (
    req: RecordedDocRequest,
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

    const req: RecordedDocRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      headers: headersRecord,
      hasExplicitContentTypeHeader: Object.keys(headersRecord).some(
        (k) => k === 'content-type',
      ),
      data: config.data,
    }
    recorded.push(req)

    if (typeof config.onUploadProgress === 'function') {
      config.onUploadProgress({
        loaded: 50,
        total: 100,
        bytes: 50,
        lengthComputable: true,
      })
      config.onUploadProgress({
        loaded: 100,
        total: 100,
        bytes: 50,
        lengthComputable: true,
      })
    }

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
    defaultTimeoutMs: 5000,
    adapter,
  })
  client.axiosInstance.interceptors.request.use((config) => {
    const rawJson = config.headers?.toJSON?.() ?? {}
    preTransformHasContentType = Object.keys(rawJson).some(
      (k) => k.toLowerCase() === 'content-type',
    )
    return config
  })

  return {
    api: createQuotationApi(client),
    recorded,
    getPreTransformHasContentType: () => preTransformHasContentType,
    setHandler(
      fn: (
        req: RecordedDocRequest,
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
const UPDATED_AT_INITIAL = '2026-12-07T10:15:30.123456+00:00'
const UPDATED_AT_NEXT = '2026-12-07T10:18:45.654321+00:00'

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
    updated_at: UPDATED_AT_INITIAL,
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

function makeDocDto(
  overrides: Partial<QuotationDocumentResponseDto> = {},
): QuotationDocumentResponseDto {
  return {
    id: DOC_ID,
    quotation_id: QUOTATION_ID,
    original_filename: 'technical-quote.pdf',
    content_type: 'application/pdf',
    file_size_bytes: 102400,
    document_hash: 'a'.repeat(64),
    created_at: '2026-12-07T10:18:45.654321+00:00',
    ...overrides,
  }
}

function makeOpenAnchoredTender(overrides: Partial<Tender> = {}): Tender {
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
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation Document Validation & FormData Rules', () => {
  it('enforces 20 MiB limit, 5-doc cap, application/pdf type, filename rules, and %PDF- signature', async () => {
    assert.equal(MAX_QUOTATION_PDF_BYTES, 20 * 1024 * 1024)
    assert.equal(MAX_QUOTATION_DOCUMENTS, 5)

    assert.equal(
      validateQuotationPdfSelection(
        { name: 'quote.pdf', type: 'application/pdf', size: 1024 },
        0,
        UPDATED_AT_INITIAL,
      ),
      null,
    )

    // Oversized > 20 MiB rejected
    assert.ok(
      validateQuotationPdfSelection(
        {
          name: 'huge.pdf',
          type: 'application/pdf',
          size: MAX_QUOTATION_PDF_BYTES + 1,
        },
        0,
        UPDATED_AT_INITIAL,
      ),
    )

    // Empty file rejected
    assert.ok(
      validateQuotationPdfSelection(
        { name: 'empty.pdf', type: 'application/pdf', size: 0 },
        0,
        UPDATED_AT_INITIAL,
      ),
    )

    // Non-PDF type rejected
    assert.ok(
      validateQuotationPdfSelection(
        { name: 'doc.pdf', type: 'text/plain', size: 1024 },
        0,
        UPDATED_AT_INITIAL,
      ),
    )

    // Path characters rejected
    assert.ok(
      validateQuotationPdfSelection(
        { name: '../bad.pdf', type: 'application/pdf', size: 1024 },
        0,
        UPDATED_AT_INITIAL,
      ),
    )

    // 5 document limit rejected
    assert.ok(
      validateQuotationPdfSelection(
        { name: 'sixth.pdf', type: 'application/pdf', size: 1024 },
        5,
        UPDATED_AT_INITIAL,
      ),
    )

    // %PDF- signature validation
    assert.equal(
      hasValidPdfSignatureBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
      true,
    )
    assert.equal(
      hasValidPdfSignatureBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14])),
      false,
    )

    const validBlob = new Blob(['%PDF-1.4\n%test'], { type: 'application/pdf' })
    const invalidBlob = new Blob(['NOTAPDF'], { type: 'application/pdf' })
    assert.equal(await validateQuotationPdfSignature(validBlob), null)
    assert.ok(await validateQuotationPdfSignature(invalidBlob))
  })

  it('builds FormData with file and exact expected_updated_at string', () => {
    const pdfBlob = new Blob(['%PDF-1.7\n'], { type: 'application/pdf' })
    const form = buildQuotationDocumentUploadFormData(
      pdfBlob,
      UPDATED_AT_INITIAL,
      'technical-quote.pdf',
    )

    assert.equal(form.get('expected_updated_at'), UPDATED_AT_INITIAL)
    assert.ok(form.get('file'))
  })

  it('locks both editing and PDF upload when confirmed_by is non-null', () => {
    const unconfirmed = mapQuotationDetailDtoToRecord(
      makeDetailDto({ confirmed_by: null }),
      makeOpenAnchoredTender(),
    )
    const confirmed = mapQuotationDetailDtoToRecord(
      makeDetailDto({ confirmed_by: '88888888-8888-8888-8888-888888888888' }),
      makeOpenAnchoredTender(),
    )

    assert.equal(
      getIntegrationQuotationDocumentUploadEligibility(
        unconfirmed,
        makeOpenAnchoredTender(),
        0,
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).uploadable,
      true,
    )

    assert.equal(
      getIntegrationQuotationDocumentUploadEligibility(
        confirmed,
        makeOpenAnchoredTender(),
        0,
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).uploadable,
      false,
    )

    assert.equal(
      getIntegrationQuotationEditEligibility(
        confirmed,
        makeOpenAnchoredTender(),
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      false,
    )
  })
})

describe('Quotation Document Upload & Listing API Transport', () => {
  it('uploads PDF via multipart FormData with headers, tracks progress, and returns quotation_updated_at without manual Content-Type', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const uploadResp: QuotationDocumentUploadResponseDto = {
      document: makeDocDto(),
      quotation_updated_at: UPDATED_AT_NEXT,
    }

    const transport = createMockDocumentTransport()
    transport.setHandler(async () => ({
      status: 201,
      data: uploadResp,
    }))

    const progressEvents: number[] = []
    const pdfBlob = new Blob(['%PDF-1.7\n'], { type: 'application/pdf' })

    const res = await transport.api.uploadDocument(
      QUOTATION_ID,
      {
        file: pdfBlob,
        filename: 'technical-quote.pdf',
        expectedUpdatedAt: UPDATED_AT_INITIAL,
      },
      {
        onUploadProgress: (pct) => progressEvents.push(pct),
      },
    )

    assert.equal(transport.recorded.length, 1)
    assert.equal(transport.recorded[0].method, 'POST')
    assert.equal(
      transport.recorded[0].url,
      `/quotations/${QUOTATION_ID}/documents`,
    )
    assert.equal(transport.recorded[0].headers['authorization'], 'Bearer sup-token')
    assert.equal(
      transport.recorded[0].headers['x-organization-id'],
      SUPPLIER_ORG_ID,
    )
    assert.equal(transport.getPreTransformHasContentType(), false)
    assert.equal(
      String(transport.recorded[0].headers['content-type'] ?? '').includes(
        'boundary=',
      ),
      false,
    )
    assert.ok(transport.recorded[0].data instanceof FormData)
    assert.equal(
      (transport.recorded[0].data as FormData).get('expected_updated_at'),
      UPDATED_AT_INITIAL,
    )
    assert.deepEqual(progressEvents, [50, 100])
    assert.equal(res.quotation_updated_at, UPDATED_AT_NEXT)
  })

  it('lists quotation documents without exposing storage paths and handles 409/413/415/422/503 cleanly without retry', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const transport = createMockDocumentTransport()
    transport.setHandler(async (req) => {
      if (req.method === 'GET' && req.url.endsWith('/documents')) {
        return {
          status: 200,
          data: [makeDocDto()],
        }
      }
      if (req.method === 'GET') {
        return {
          status: 200,
          data: makeDetailDto({ updated_at: UPDATED_AT_NEXT }),
        }
      }
      return {
        status: 409,
        data: { detail: 'Quotation changed. Reload before uploading.' },
      }
    })

    const docs = await transport.api.listDocuments(QUOTATION_ID)
    assert.equal(docs.length, 1)
    const mapped = mapQuotationDocumentDtoToRecord(docs[0])
    assert.equal(mapped.originalFilename, 'technical-quote.pdf')
    assert.equal('storagePath' in (mapped as unknown as Record<string, unknown>), false)

    const pdfBlob = new Blob(['%PDF-1.7\n'], { type: 'application/pdf' })
    let uploadErr: unknown = null
    try {
      await transport.api.uploadDocument(QUOTATION_ID, {
        file: pdfBlob,
        filename: 'technical-quote.pdf',
        expectedUpdatedAt: UPDATED_AT_INITIAL,
      })
    } catch (err) {
      uploadErr = err
    }

    assert.ok(isAppApiError(uploadErr) && uploadErr.details.statusCode === 409)
    const resolution = await resolveQuotationPatchConflict({
      error: uploadErr,
      fetchLatest: async () =>
        mapQuotationDetailDtoToRecord(
          await transport.api.getQuotationById(QUOTATION_ID),
        ),
    })
    assert.equal(resolution.kind, 'stale_revision')
    assert.equal(resolution.latestQuotation?.rawUpdatedAt, UPDATED_AT_NEXT)
    // Only 1 POST attempt (never retried on 409)
    assert.equal(
      transport.recorded.filter((r) => r.method === 'POST').length,
      1,
    )

    for (const [status, detail] of [
      [413, 'PDF exceeds the 20 MiB limit.'],
      [415, 'Only PDF documents are supported.'],
      [422, 'Invalid PDF document.'],
      [503, 'Private document storage is unavailable.'],
    ] as const) {
      transport.setHandler(async () => ({ status, data: { detail } }))
      await assert.rejects(
        () =>
          transport.api.uploadDocument(QUOTATION_ID, {
            file: pdfBlob,
            filename: 'quote.pdf',
            expectedUpdatedAt: UPDATED_AT_NEXT,
          }),
        (err: unknown) =>
          isAppApiError(err) &&
          err.details.statusCode === status &&
          err.message === detail,
      )
    }
  })
})

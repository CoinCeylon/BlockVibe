import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createQuotationApi } from '../src/services/api/quotationApiCore'
import type {
  QuotationBackendDocumentRecord,
  QuotationExtractionAttempt,
} from '../src/types/quotation'
import type {
  QuotationConfirmationResponseDto,
  QuotationDetailResponseDto,
  QuotationSummaryResponseDto,
} from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import {
  CONFIRMED_AWAITING_SUBMISSION_LABEL,
  getQuotationConfirmationEligibility,
  getQuotationDisplayStatusLabel,
  isQuotationConfirmedAwaitingSubmission,
  mapConfirmationResponseDtoToResult,
  mapConfirmQuotationRequest,
} from '../src/utils/quotationConfirmation'
import { resolveQuotationPatchConflict } from '../src/utils/quotationConflict'
import { getDocumentExtractionEligibility } from '../src/utils/quotationExtraction'
import {
  getIntegrationQuotationDocumentUploadEligibility,
  getIntegrationQuotationEditEligibility,
  mapQuotationDetailDtoToRecord,
  mapQuotationSummaryDtoToRecord,
} from '../src/utils/quotationMappers'

interface RecordedConfirmRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
}

function createMockConfirmationTransport() {
  const recorded: RecordedConfirmRequest[] = []
  let nextHandler: (
    req: RecordedConfirmRequest,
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

    const req: RecordedConfirmRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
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
        req: RecordedConfirmRequest,
        rawConfig: InternalAxiosRequestConfig,
      ) => Promise<{ status: number; data: unknown }>,
    ) {
      nextHandler = fn
    },
  }
}

const TENDER_ID = '11111111-1111-1111-1111-111111111111'
const TENDER_ITEM_ID = '55555555-5555-5555-5555-555555555555'
const QUOTATION_ID = '22222222-2222-2222-2222-222222222222'
const SUPPLIER_ORG_ID = '33333333-3333-3333-3333-333333333333'
const USER_ID = '66666666-6666-6666-6666-666666666666'
const DOC_ID = '77777777-7777-7777-7777-777777777777'
const EXTRACT_ID = '99999999-9999-9999-9999-999999999999'
const EXACT_UPDATED_AT = '2026-12-10T04:10:00.123456+00:00'
const CONFIRMED_UPDATED_AT = '2026-12-10T04:12:30.654321+00:00'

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
    items: [
      {
        id: TENDER_ITEM_ID,
        name: 'Rack Server',
        description: '2U server',
        quantity: 2,
        unit: 'unit',
        technicalSpecifications: '64GB RAM',
        minimumWarranty: '24 months',
        minWarrantyMonths: 24,
        additionalRequirements: '',
      },
    ],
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

function makeCompleteDetailDto(
  overrides: Partial<QuotationDetailResponseDto> = {},
): QuotationDetailResponseDto {
  return {
    id: QUOTATION_ID,
    tender_id: TENDER_ID,
    supplier_organization_id: SUPPLIER_ORG_ID,
    quotation_reference: 'QTN-2026-0001',
    supplier_name: 'LankaTech Solutions',
    currency: 'LKR',
    total_price_minor: 200000,
    status: 'draft',
    created_at: '2026-12-01T08:00:00.000000+00:00',
    updated_at: EXACT_UPDATED_AT,
    submitted_at: null,
    confirmed_by: null,
    schema_version: '1.0',
    quotation_date: '2026-12-09',
    subtotal_minor: 200000,
    tax_minor: 0,
    discount_minor: 0,
    delivery_days: 10,
    valid_until: '2027-01-15',
    payment_terms: 'Net 30',
    submission_sequence: null,
    items: [
      {
        id: 'item-1',
        tender_item_id: TENDER_ITEM_ID,
        position: 1,
        description: 'Rack Server R750',
        quantity: 2,
        unit_price_minor: 100000,
        line_total_minor: 200000,
        specifications: { ram_gb: 64 },
        brand: 'Dell',
        model: 'R750',
        warranty_months: 36,
      },
    ],
    ...overrides,
  }
}

function makeDoc(): QuotationBackendDocumentRecord {
  return {
    id: DOC_ID,
    quotationId: QUOTATION_ID,
    originalFilename: 'quote.pdf',
    contentType: 'application/pdf',
    fileSizeBytes: 51200,
    documentHash: 'a'.repeat(64),
    createdAt: '2026-12-09T09:00:00Z',
  }
}

function makeExtraction(
  status: QuotationExtractionAttempt['extractionStatus'] = 'needs_review',
): QuotationExtractionAttempt {
  return {
    extractionId: EXTRACT_ID,
    documentId: DOC_ID,
    quotationId: QUOTATION_ID,
    extractionStatus: status,
    reviewStatus: 'pending',
    result:
      status === 'extracted' || status === 'needs_review'
        ? {
            schemaVersion: '1.0',
            quotationId: QUOTATION_ID,
            tenderId: TENDER_ID,
            supplierName: 'LankaTech Solutions',
            quotationReference: 'QTN-2026-0001',
            quotationDate: '2026-12-09',
            currency: 'LKR',
            items: [],
            subtotalMinor: 200000,
            taxMinor: 0,
            discountMinor: 0,
            totalPriceMinor: 200000,
            deliveryDays: 10,
            validUntil: '2027-01-15',
            paymentTerms: 'Net 30',
            extractionConfidence: 0.9,
            validationWarnings: [],
            extractionStatus: status,
            missingFields: [],
          }
        : null,
    processingTimeMs: 1200,
    errorCode: status === 'failed' ? 'AI_TRANSPORT_FAILED' : null,
    completedAt: status === 'processing' ? null : '2026-12-09T09:01:00Z',
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation Confirmation Request, Status & Post-Confirmation Locks', () => {
  it('maps strictly scoped QuotationConfirmRequest with exact timestamp and acknowledged: true', () => {
    const req = mapConfirmQuotationRequest({
      expectedUpdatedAt: EXACT_UPDATED_AT,
      documentId: DOC_ID,
      extractionId: EXTRACT_ID,
      acknowledged: true,
    })

    assert.deepEqual(req, {
      expected_updated_at: EXACT_UPDATED_AT,
      document_id: DOC_ID,
      extraction_id: EXTRACT_ID,
      acknowledged: true,
    })

    assert.throws(() =>
      mapConfirmQuotationRequest({
        expectedUpdatedAt: EXACT_UPDATED_AT,
        documentId: DOC_ID,
        extractionId: EXTRACT_ID,
        acknowledged: false,
      }),
    )
  })

  it('maps confirmed_by in summary/detail and displays "Confirmed — awaiting submission" without marking submitted', () => {
    const summaryDto: QuotationSummaryResponseDto = {
      id: QUOTATION_ID,
      tender_id: TENDER_ID,
      supplier_organization_id: SUPPLIER_ORG_ID,
      quotation_reference: 'QTN-2026-0001',
      supplier_name: 'LankaTech Solutions',
      currency: 'LKR',
      total_price_minor: 200000,
      status: 'draft',
      created_at: '2026-12-01T08:00:00Z',
      updated_at: CONFIRMED_UPDATED_AT,
      submitted_at: null,
      confirmed_by: USER_ID,
    }

    const summaryRecord = mapQuotationSummaryDtoToRecord(summaryDto)
    assert.equal(summaryRecord.confirmedBy, USER_ID)
    assert.equal(summaryRecord.status, 'Draft')
    assert.equal(summaryRecord.submittedAt, '')
    assert.equal(isQuotationConfirmedAwaitingSubmission(summaryRecord), true)
    assert.equal(
      getQuotationDisplayStatusLabel(summaryRecord),
      CONFIRMED_AWAITING_SUBMISSION_LABEL,
    )

    const detailRecord = mapQuotationDetailDtoToRecord(
      makeCompleteDetailDto({
        confirmed_by: USER_ID,
        updated_at: CONFIRMED_UPDATED_AT,
      }),
      makeOpenAnchoredTender(),
    )
    assert.equal(detailRecord.confirmedBy, USER_ID)
    assert.equal(isQuotationConfirmedAwaitingSubmission(detailRecord), true)

    // Post-confirmation: editing, upload, and extraction must all be locked
    assert.equal(
      getIntegrationQuotationEditEligibility(
        detailRecord,
        makeOpenAnchoredTender(),
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      false,
    )
    assert.equal(
      getIntegrationQuotationDocumentUploadEligibility(
        detailRecord,
        makeOpenAnchoredTender(),
        1,
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).uploadable,
      false,
    )
    assert.equal(
      getDocumentExtractionEligibility({
        quotation: detailRecord,
        linkedTender: makeOpenAnchoredTender(),
        attempts: [],
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
      }).canExtract,
      false,
    )
  })

  it('requires acknowledgement, saved edits, extracted/needs_review extraction, and complete financials before confirming', () => {
    const tender = makeOpenAnchoredTender()
    const completeQuote = mapQuotationDetailDtoToRecord(
      makeCompleteDetailDto(),
      tender,
    )
    const doc = makeDoc()
    const extracted = makeExtraction('extracted')
    const needsReview = makeExtraction('needs_review')
    const failed = makeExtraction('failed')

    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: completeQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: extracted,
        acknowledged: true,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      true,
    )

    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: completeQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: needsReview,
        acknowledged: true,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      true,
    )

    // Unsaved edits block confirmation
    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: completeQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: extracted,
        acknowledged: true,
        hasUnsavedEdits: true,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      false,
    )

    // Unacknowledged blocks confirmation
    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: completeQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: extracted,
        acknowledged: false,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      false,
    )

    // Failed extraction blocks confirmation
    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: completeQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: failed,
        acknowledged: true,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      false,
    )

    // Incomplete quotation financials block confirmation
    const incompleteQuote = mapQuotationDetailDtoToRecord(
      makeCompleteDetailDto({ total_price_minor: null }),
      tender,
    )
    assert.equal(
      getQuotationConfirmationEligibility({
        quotation: incompleteQuote,
        linkedTender: tender,
        selectedDocument: doc,
        selectedExtraction: extracted,
        acknowledged: true,
        activeRole: 'supplier',
        activeOrganizationId: SUPPLIER_ORG_ID,
        todayIsoDate: '2026-12-10',
      }).confirmable,
      false,
    )
  })
})

describe('Quotation Confirmation API Transport & Error Handling', () => {
  it('calls POST /quotations/{quotation_id}/confirm with auth headers, updates revision, and resolves 409 without retrying', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const confirmDto: QuotationConfirmationResponseDto = {
      quotation_id: QUOTATION_ID,
      document_id: DOC_ID,
      extraction_id: EXTRACT_ID,
      confirmed_by: USER_ID,
      confirmed_at: CONFIRMED_UPDATED_AT,
      quotation_updated_at: CONFIRMED_UPDATED_AT,
      status: 'draft',
      is_confirmed: true,
    }

    const transport = createMockConfirmationTransport()
    transport.setHandler(async () => ({ status: 200, data: confirmDto }))

    const resDto = await transport.api.confirmQuotation(
      QUOTATION_ID,
      mapConfirmQuotationRequest({
        expectedUpdatedAt: EXACT_UPDATED_AT,
        documentId: DOC_ID,
        extractionId: EXTRACT_ID,
        acknowledged: true,
      }),
    )

    const mapped = mapConfirmationResponseDtoToResult(resDto)
    assert.equal(transport.recorded.length, 1)
    assert.equal(transport.recorded[0].method, 'POST')
    assert.equal(
      transport.recorded[0].url,
      `/quotations/${QUOTATION_ID}/confirm`,
    )
    assert.equal(transport.recorded[0].headers['authorization'], 'Bearer sup-token')
    assert.equal(
      transport.recorded[0].headers['x-organization-id'],
      SUPPLIER_ORG_ID,
    )
    assert.equal(mapped.confirmedBy, USER_ID)
    assert.equal(mapped.quotationUpdatedAt, CONFIRMED_UPDATED_AT)
    assert.equal(mapped.status, 'draft')
    assert.equal(mapped.isConfirmed, true)

    // Stale revision 409 refreshes quotation details without retrying POST /confirm
    transport.setHandler(async (req) => {
      if (req.method === 'POST') {
        return {
          status: 409,
          data: { detail: 'Quotation changed. Reload before confirming.' },
        }
      }
      return {
        status: 200,
        data: makeCompleteDetailDto({ updated_at: CONFIRMED_UPDATED_AT }),
      }
    })

    let confirmErr: unknown = null
    try {
      await transport.api.confirmQuotation(
        QUOTATION_ID,
        mapConfirmQuotationRequest({
          expectedUpdatedAt: EXACT_UPDATED_AT,
          documentId: DOC_ID,
          extractionId: EXTRACT_ID,
          acknowledged: true,
        }),
      )
    } catch (err) {
      confirmErr = err
    }

    assert.ok(isAppApiError(confirmErr) && confirmErr.details.statusCode === 409)
    const resolution = await resolveQuotationPatchConflict({
      error: confirmErr,
      fetchLatest: async () =>
        mapQuotationDetailDtoToRecord(
          await transport.api.getQuotationById(QUOTATION_ID),
        ),
    })
    assert.equal(resolution.kind, 'stale_revision')
    assert.equal(resolution.latestQuotation?.rawUpdatedAt, CONFIRMED_UPDATED_AT)
    assert.equal(
      transport.recorded.filter((r) => r.method === 'POST').length,
      2,
    )

    for (const [status, detail] of [
      [403, 'Insufficient supplier permission'],
      [404, 'Quotation or document unavailable'],
      [422, 'Supplier acknowledgement is required.'],
      [503, 'Private document storage is unavailable.'],
    ] as const) {
      transport.setHandler(async () => ({ status, data: { detail } }))
      await assert.rejects(
        () =>
          transport.api.confirmQuotation(
            QUOTATION_ID,
            mapConfirmQuotationRequest({
              expectedUpdatedAt: CONFIRMED_UPDATED_AT,
              documentId: DOC_ID,
              extractionId: EXTRACT_ID,
              acknowledged: true,
            }),
          ),
        (err: unknown) =>
          isAppApiError(err) &&
          err.details.statusCode === status &&
          err.message === detail,
      )
    }

    // 403 preserves session; 401 clears session
    assert.equal(authSession.getAccessToken(), 'sup-token')
    transport.setHandler(async () => ({
      status: 401,
      data: { detail: 'Authentication required' },
    }))
    await assert.rejects(() =>
      transport.api.confirmQuotation(
        QUOTATION_ID,
        mapConfirmQuotationRequest({
          expectedUpdatedAt: CONFIRMED_UPDATED_AT,
          documentId: DOC_ID,
          extractionId: EXTRACT_ID,
          acknowledged: true,
        }),
      ),
    )
    assert.equal(authSession.getAccessToken(), null)
  })
})

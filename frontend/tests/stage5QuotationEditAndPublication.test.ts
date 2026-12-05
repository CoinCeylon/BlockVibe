import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { AppApiError, isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import { createQuotationApi } from '../src/services/api/quotationApiCore'
import {
  assertBuyerPublicationAccess,
  createTenderApi,
} from '../src/services/api/tenderApiCore'
import type { IntegrationQuotationEditDraft } from '../src/types/quotation'
import type { QuotationDetailResponseDto } from '../src/types/quotationApi'
import type { Tender } from '../src/types/tender'
import type { PublicationStatusResponseDto } from '../src/types/tenderApi'
import {
  nullableMinorUnitsToEditableRupeesString,
  nullableNonNegativeRupeesToMinorUnits,
} from '../src/utils/money'
import { resolveQuotationPatchConflict } from '../src/utils/quotationConflict'
import { validateIntegrationQuotationDraft } from '../src/utils/quotationEditValidation'
import {
  getIntegrationQuotationEditEligibility,
  mapEditDraftToQuotationEditRequest,
  mapQuotationDetailDtoToRecord,
  mapQuotationRecordToEditDraft,
} from '../src/utils/quotationMappers'
import {
  isSafeHttpUrl,
  isValidCardanoTxHash,
  mapPublicationStatusDtoToDomain,
} from '../src/utils/tenderMappers'

interface RecordedRequest {
  method: string
  url: string
  headers: Record<string, string>
  data: unknown
}

function createMockTransport() {
  const recorded: RecordedRequest[] = []
  let nextHandler: (
    req: RecordedRequest,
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

    const req: RecordedRequest = {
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
    defaultTimeoutMs: 5000,
    adapter,
  })

  return {
    quotationApi: createQuotationApi(client),
    tenderApi: createTenderApi(client),
    recorded,
    setHandler(
      fn: (
        req: RecordedRequest,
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
const BUYER_ORG_ID = '44444444-4444-4444-4444-444444444444'
const TENDER_ITEM_ID = '55555555-5555-5555-5555-555555555555'
const MICROSECOND_TIMESTAMP_UTC = '2026-12-05T02:45:30.123456+00:00'
const MICROSECOND_TIMESTAMP_OFFSET = '2026-12-05T08:15:30.000789+05:30'

function makeBackendDetail(
  overrides: Partial<QuotationDetailResponseDto> = {},
): QuotationDetailResponseDto {
  return {
    id: QUOTATION_ID,
    tender_id: TENDER_ID,
    supplier_organization_id: SUPPLIER_ORG_ID,
    quotation_reference: null,
    supplier_name: null,
    currency: 'LKR',
    total_price_minor: null,
    status: 'draft',
    created_at: '2026-12-01T08:00:00.000000+00:00',
    updated_at: MICROSECOND_TIMESTAMP_UTC,
    submitted_at: null,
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
    ...overrides,
  }
}

function makePublicationDto(
  overrides: Partial<PublicationStatusResponseDto> = {},
): PublicationStatusResponseDto {
  return {
    tender_id: TENDER_ID,
    tender_status: 'draft',
    rule_version: 2,
    publication_state: 'NOT_STARTED',
    rule_commitment: null,
    operation_id: null,
    operation_state: null,
    anchor_status: null,
    cardano_tx_id: null,
    confirmations: 0,
    network: null,
    explorer_url: null,
    submission_deadline: '2026-12-20T12:00:00+05:30',
    published_at: null,
    deadline_passed: false,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Quotation Editing Snapshot, Precision & Validation', () => {
  it('builds a complete 12-field PATCH snapshot with explicit nulls and zero preserved, omitting server-only fields', () => {
    const detail = makeBackendDetail({
      updated_at: MICROSECOND_TIMESTAMP_UTC,
      tax_minor: 0,
      discount_minor: 0,
      items: [
        {
          id: '66666666-6666-6666-6666-666666666666',
          tender_item_id: TENDER_ITEM_ID,
          position: 1,
          description: 'PowerEdge R750',
          quantity: 2,
          unit_price_minor: 12500000,
          line_total_minor: 25000000,
          specifications: { ram_gb: 64, ecc: true },
          brand: 'Dell',
          model: 'R750',
          warranty_months: 36,
        },
      ],
    })

    const record = mapQuotationDetailDtoToRecord(detail, makeOpenAnchoredTender())
    const draft = mapQuotationRecordToEditDraft(record)
    assert.equal(draft.expectedUpdatedAt, MICROSECOND_TIMESTAMP_UTC)
    assert.equal(draft.taxRupees, '0')
    assert.equal(draft.discountRupees, '0')
    assert.equal(draft.subtotalRupees, '')
    assert.equal(draft.persistedItemCount, 1)

    const payload = mapEditDraftToQuotationEditRequest(draft)
    const expectedTopKeys = [
      'expected_updated_at',
      'supplier_name',
      'quotation_reference',
      'quotation_date',
      'subtotal_minor',
      'tax_minor',
      'discount_minor',
      'total_price_minor',
      'delivery_days',
      'valid_until',
      'payment_terms',
      'items',
    ].sort()

    assert.deepEqual(Object.keys(payload).sort(), expectedTopKeys)
    assert.equal(payload.expected_updated_at, MICROSECOND_TIMESTAMP_UTC)
    assert.equal(payload.supplier_name, null)
    assert.equal(payload.quotation_reference, null)
    assert.equal(payload.quotation_date, null)
    assert.equal(payload.subtotal_minor, null)
    assert.equal(payload.tax_minor, 0)
    assert.equal(payload.discount_minor, 0)
    assert.equal(payload.total_price_minor, null)
    assert.equal(payload.delivery_days, null)
    assert.equal(payload.valid_until, null)
    assert.equal(payload.payment_terms, null)

    const itemPayload = payload.items[0] as unknown as Record<string, unknown>
    assert.equal('id' in itemPayload, false)
    assert.equal('position' in itemPayload, false)
    assert.equal(itemPayload.tender_item_id, TENDER_ITEM_ID)
    assert.equal(itemPayload.unit_price_minor, 12500000)
    assert.equal(itemPayload.line_total_minor, 25000000)
    assert.deepEqual(itemPayload.specifications, { ram_gb: 64, ecc: true })
  })

  it('preserves exact microsecond precision and timezone offsets on updated_at without JS Date normalization', () => {
    const recordUtc = mapQuotationDetailDtoToRecord(
      makeBackendDetail({ updated_at: MICROSECOND_TIMESTAMP_UTC }),
    )
    const draftUtc = mapQuotationRecordToEditDraft(recordUtc)
    const payloadUtc = mapEditDraftToQuotationEditRequest(draftUtc)
    assert.equal(payloadUtc.expected_updated_at, MICROSECOND_TIMESTAMP_UTC)

    const recordTz = mapQuotationDetailDtoToRecord(
      makeBackendDetail({ updated_at: MICROSECOND_TIMESTAMP_OFFSET }),
    )
    const draftTz = mapQuotationRecordToEditDraft(recordTz)
    const payloadTz = mapEditDraftToQuotationEditRequest(draftTz)
    assert.equal(payloadTz.expected_updated_at, MICROSECOND_TIMESTAMP_OFFSET)
  })

  it('handles nullable vs zero money conversion safely without float drift', () => {
    assert.equal(nullableNonNegativeRupeesToMinorUnits(''), null)
    assert.equal(nullableNonNegativeRupeesToMinorUnits(null), null)
    assert.equal(nullableNonNegativeRupeesToMinorUnits('0'), 0)
    assert.equal(nullableNonNegativeRupeesToMinorUnits('0.00'), 0)
    assert.equal(nullableNonNegativeRupeesToMinorUnits('100'), 10000)
    assert.equal(nullableNonNegativeRupeesToMinorUnits('125,000'), 12500000)
    assert.equal(nullableNonNegativeRupeesToMinorUnits('2,500,000.55'), 250000055)
    assert.throws(() => nullableNonNegativeRupeesToMinorUnits('12.345'))
    assert.throws(() => nullableNonNegativeRupeesToMinorUnits('-1'))
    assert.equal(nullableMinorUnitsToEditableRupeesString(null), '')
    assert.equal(nullableMinorUnitsToEditableRupeesString(0), '0')
    assert.equal(nullableMinorUnitsToEditableRupeesString(12500050), '125000.50')
  })

  it('validates line totals, subtotals, final totals, date order, foreign items, and incomplete drafts', () => {
    const baseDraft: IntegrationQuotationEditDraft = {
      expectedUpdatedAt: MICROSECOND_TIMESTAMP_UTC,
      supplierName: '',
      quotationReference: '',
      quotationDate: '',
      subtotalRupees: '',
      taxRupees: '',
      discountRupees: '',
      totalPriceRupees: '',
      deliveryDays: '',
      validUntil: '',
      paymentTerms: '',
      persistedItemCount: 1,
      items: [
        {
          existingServerItemId: 'existing-1',
          tenderItemId: TENDER_ITEM_ID,
          description: 'Incomplete draft item',
          quantity: '2',
          unitPriceRupees: '',
          lineTotalRupees: '',
          brand: '',
          model: '',
          warrantyMonths: '',
          specifications: [],
        },
      ],
    }

    assert.equal(
      validateIntegrationQuotationDraft(baseDraft, new Set([TENDER_ITEM_ID]))
        .isValid,
      true,
    )

    const mismatchLine = validateIntegrationQuotationDraft({
      ...baseDraft,
      items: [
        {
          ...baseDraft.items[0],
          quantity: '2',
          unitPriceRupees: '100',
          lineTotalRupees: '250',
        },
      ],
    })
    assert.equal(mismatchLine.isValid, false)
    assert.ok(mismatchLine.itemErrors[0]?.lineTotalRupees)

    const mismatchSubtotal = validateIntegrationQuotationDraft({
      ...baseDraft,
      subtotalRupees: '300',
      items: [
        {
          ...baseDraft.items[0],
          quantity: '2',
          unitPriceRupees: '100',
          lineTotalRupees: '200',
        },
      ],
    })
    assert.equal(mismatchSubtotal.isValid, false)
    assert.ok(mismatchSubtotal.fieldErrors.subtotalRupees)

    const mismatchTotal = validateIntegrationQuotationDraft({
      ...baseDraft,
      subtotalRupees: '200',
      taxRupees: '30',
      discountRupees: '10',
      totalPriceRupees: '250',
      items: [
        {
          ...baseDraft.items[0],
          quantity: '2',
          unitPriceRupees: '100',
          lineTotalRupees: '200',
        },
      ],
    })
    assert.equal(mismatchTotal.isValid, false)
    assert.ok(mismatchTotal.fieldErrors.totalPriceRupees)

    const badDateOrder = validateIntegrationQuotationDraft({
      ...baseDraft,
      quotationDate: '2026-12-15',
      validUntil: '2026-12-10',
    })
    assert.equal(badDateOrder.isValid, false)
    assert.ok(badDateOrder.fieldErrors.validUntil)

    const removedPersisted = validateIntegrationQuotationDraft({
      ...baseDraft,
      items: [],
    })
    assert.equal(removedPersisted.isValid, false)
    assert.ok(removedPersisted.fieldErrors.items)

    const foreignTenderItem = validateIntegrationQuotationDraft(
      {
        ...baseDraft,
        items: [
          {
            ...baseDraft.items[0],
            tenderItemId: '99999999-9999-9999-9999-999999999999',
          },
        ],
      },
      new Set([TENDER_ITEM_ID]),
    )
    assert.equal(foreignTenderItem.isValid, false)
    assert.ok(foreignTenderItem.itemErrors[0]?.tenderItemId)
  })

  it('restricts editing to owning supplier draft quotations linked to open anchored tenders', () => {
    const draftRecord = mapQuotationDetailDtoToRecord(
      makeBackendDetail(),
      makeOpenAnchoredTender(),
    )
    assert.equal(
      getIntegrationQuotationEditEligibility(
        draftRecord,
        makeOpenAnchoredTender(),
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      true,
    )

    assert.equal(
      getIntegrationQuotationEditEligibility(
        draftRecord,
        makeOpenAnchoredTender(),
        { activeRole: 'buyer', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      false,
    )

    assert.equal(
      getIntegrationQuotationEditEligibility(
        draftRecord,
        makeOpenAnchoredTender(),
        { activeRole: 'supplier', activeOrganizationId: 'other-org' },
      ).editable,
      false,
    )

    const acceptedRecord = mapQuotationDetailDtoToRecord(
      makeBackendDetail({ status: 'accepted', submitted_at: '2026-12-03T10:00:00Z' }),
      makeOpenAnchoredTender(),
    )
    assert.equal(
      getIntegrationQuotationEditEligibility(
        acceptedRecord,
        makeOpenAnchoredTender(),
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      false,
    )

    assert.equal(
      getIntegrationQuotationEditEligibility(
        draftRecord,
        makeOpenAnchoredTender({ ruleCommitment: null }),
        { activeRole: 'supplier', activeOrganizationId: SUPPLIER_ORG_ID },
      ).editable,
      false,
    )
  })
})

describe('Quotation Editing API Transport & 409 Conflict Resolution', () => {
  it('sends PATCH snapshot with Authorization & X-Organization-ID and replaces updated_at revision on success', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const transport = createMockTransport()
    transport.setHandler(async () => ({
      status: 200,
      data: makeBackendDetail({
        supplier_name: 'LankaTech Solutions',
        updated_at: MICROSECOND_TIMESTAMP_OFFSET,
      }),
    }))

    const initial = mapQuotationDetailDtoToRecord(makeBackendDetail())
    const draft = mapQuotationRecordToEditDraft(initial)
    draft.supplierName = 'LankaTech Solutions'

    const payload = mapEditDraftToQuotationEditRequest(draft)
    const updatedDto = await transport.quotationApi.updateDraft(
      QUOTATION_ID,
      payload,
    )
    const updatedRecord = mapQuotationDetailDtoToRecord(updatedDto)

    assert.equal(transport.recorded.length, 1)
    assert.equal(transport.recorded[0].method, 'PATCH')
    assert.equal(transport.recorded[0].url, `/quotations/${QUOTATION_ID}`)
    assert.equal(transport.recorded[0].headers['authorization'], 'Bearer sup-token')
    assert.equal(
      transport.recorded[0].headers['x-organization-id'],
      SUPPLIER_ORG_ID,
    )
    assert.equal(updatedRecord.rawUpdatedAt, MICROSECOND_TIMESTAMP_OFFSET)
  })

  it('resolves stale revision 409 by fetching latest quotation without retrying PATCH and distinguishes non-editable 409', async () => {
    authSession.setTokens({
      access_token: 'sup-token',
      refresh_token: 'sup-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(SUPPLIER_ORG_ID)

    const transport = createMockTransport()
    transport.setHandler(async (req) => {
      if (req.method === 'PATCH') {
        return {
          status: 409,
          data: { detail: 'Quotation changed. Reload before editing.' },
        }
      }
      return {
        status: 200,
        data: makeBackendDetail({
          supplier_name: 'Latest Server Value',
          updated_at: MICROSECOND_TIMESTAMP_OFFSET,
        }),
      }
    })

    const initialDraft = mapQuotationRecordToEditDraft(
      mapQuotationDetailDtoToRecord(makeBackendDetail()),
    )
    let caughtError: unknown = null
    try {
      await transport.quotationApi.updateDraft(
        QUOTATION_ID,
        mapEditDraftToQuotationEditRequest(initialDraft),
      )
    } catch (err) {
      caughtError = err
    }

    assert.ok(isAppApiError(caughtError) && caughtError.details.statusCode === 409)

    const staleResolution = await resolveQuotationPatchConflict({
      error: caughtError,
      fetchLatest: async () => {
        const latest = await transport.quotationApi.getQuotationById(QUOTATION_ID)
        return mapQuotationDetailDtoToRecord(latest)
      },
    })

    assert.equal(staleResolution.kind, 'stale_revision')
    assert.equal(staleResolution.canContinueEditing, true)
    assert.equal(
      staleResolution.latestQuotation?.rawUpdatedAt,
      MICROSECOND_TIMESTAMP_OFFSET,
    )
    // Only 1 PATCH attempt + 1 GET reload (never auto-retried PATCH).
    assert.equal(
      transport.recorded.filter((r) => r.method === 'PATCH').length,
      1,
    )
    assert.equal(
      transport.recorded.filter((r) => r.method === 'GET').length,
      1,
    )

    const lockedResolution = await resolveQuotationPatchConflict({
      error: new AppApiError({
        code: 'CONFLICT',
        message: 'Quotation is no longer editable.',
        statusCode: 409,
        moduleName: 'Backend Quotations',
        retryable: false,
      }),
      fetchLatest: async () =>
        mapQuotationDetailDtoToRecord(
          makeBackendDetail({
            status: 'accepted',
            submitted_at: '2026-12-05T08:00:00Z',
          }),
        ),
    })
    assert.equal(lockedResolution.kind, 'non_editable')
    assert.equal(lockedResolution.canContinueEditing, false)
  })
})

describe('Buyer Tender Publication Status Integration', () => {
  it('restricts publication status calls to active buyer organizations', () => {
    assert.throws(
      () => assertBuyerPublicationAccess('supplier', SUPPLIER_ORG_ID),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.throws(
      () => assertBuyerPublicationAccess('auditor', BUYER_ORG_ID),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.throws(
      () => assertBuyerPublicationAccess('buyer', null),
      (err: unknown) => isAppApiError(err) && err.details.statusCode === 403,
    )
    assert.equal(
      assertBuyerPublicationAccess('buyer', BUYER_ORG_ID),
      BUYER_ORG_ID,
    )
  })

  it('retrieves and maps GET /tenders/{tender_id}/publication faithfully without inferring PUBLISHED', async () => {
    authSession.setTokens({
      access_token: 'buyer-token',
      refresh_token: 'buyer-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId(BUYER_ORG_ID)

    const validTx = 'a'.repeat(64)
    const transport = createMockTransport()
    transport.setHandler(async () => ({
      status: 200,
      data: makePublicationDto({
        publication_state: 'CONFIRMED_AWAITING_PUBLICATION',
        rule_commitment: '0xcommit123',
        anchor_status: 'confirmed',
        cardano_tx_id: validTx,
        confirmations: 3,
        network: 'preprod',
        explorer_url: `https://preprod.cardanoscan.io/transaction/${validTx}`,
      }),
    }))

    const dto = await transport.tenderApi.getPublicationStatus(TENDER_ID)
    const mapped = mapPublicationStatusDtoToDomain(dto)

    assert.equal(transport.recorded[0].method, 'GET')
    assert.equal(
      transport.recorded[0].url,
      `/tenders/${TENDER_ID}/publication`,
    )
    assert.equal(
      transport.recorded[0].headers['x-organization-id'],
      BUYER_ORG_ID,
    )
    assert.equal(mapped.publicationState, 'CONFIRMED_AWAITING_PUBLICATION')
    assert.equal(mapped.publishedAt, null)
    assert.equal(mapped.confirmations, 3)
    assert.equal(isValidCardanoTxHash(mapped.cardanoTxId), true)
    assert.equal(isValidCardanoTxHash('short-tx'), false)
    assert.equal(isSafeHttpUrl(mapped.explorerUrl), true)
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false)
  })
})

import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { createApiClient } from '../src/services/api/httpClientCore'
import { isAppApiError } from '../src/services/api/apiErrors'
import { authSession } from '../src/services/api/authSession'
import { createTenderApi } from '../src/services/api/tenderApiCore'
import type { TenderFormValues } from '../src/types/tender'
import type {
  TenderDetailResponseDto,
  TenderSummaryResponseDto,
} from '../src/types/tenderApi'
import { extractAuthErrorMessage } from '../src/utils/authErrors'
import {
  formatLkrFromMinorUnits,
  minorUnitsToEditableRupeesString,
  minorUnitsToRupees,
  rupeesToMinorUnits,
  validateRupeesInput,
} from '../src/utils/money'
import {
  mapCancelTenderRequest,
  mapFormValuesToCreateRequest,
  mapFormValuesToUpdateRequest,
  mapTenderDetailDtoToTender,
  mapTenderSummaryDtoToTender,
  parseItemWarrantyMonths,
  toDateTimeLocalInputValue,
  toTimezoneAwareIsoUtc,
  yearsToWarrantyMonths,
} from '../src/utils/tenderMappers'
import {
  validateSupplierRequirements,
  validateTenderBudgetTimeline,
  validateTenderItems,
} from '../src/utils/tenderValidation'

interface RecordedTenderRequest {
  method: string
  url: string
  params?: Record<string, unknown>
  headers: Record<string, string>
  data: unknown
}

function createMockTenderClient(
  handler: (
    req: RecordedTenderRequest,
    rawConfig: InternalAxiosRequestConfig,
  ) => Promise<{ status: number; data: unknown }>,
) {
  const recorded: RecordedTenderRequest[] = []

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

    const req: RecordedTenderRequest = {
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

  return { client, recorded }
}

function makeSampleFormValues(
  overrides: Partial<TenderFormValues> = {},
): TenderFormValues {
  const futureIso = new Date(Date.now() + 7 * 86_400_000).toISOString()

  return {
    title: 'University Laptop Procurement',
    category: 'IT Equipment',
    organizationName: 'Colombo Institute of Technology',
    department: 'Computer Science Department',
    description: 'Supply 10 laptops for a computer laboratory.',
    contactPerson: 'Nadia Perera',
    contactEmail: 'buyer@example.com',
    items: [
      {
        id: 'item-local-1',
        name: 'Laptop Workstation',
        description: '16-inch laboratory workstation',
        quantity: 10,
        unit: 'unit',
        technicalSpecifications: 'min_ram_gb: 16, SSD: 512GB',
        minimumWarranty: '24 months',
        minWarrantyMonths: 24,
        additionalRequirements: 'Factory sealed',
      },
    ],
    maxBudget: '2500000',
    currency: 'LKR',
    submissionDeadline: toDateTimeLocalInputValue(futureIso),
    expectedDeliveryDate: '',
    deliveryLocation: 'Colombo 07',
    paymentTerms: 'Pending contract terms',
    commercialConditions: '',
    eligibilityRequirements: {
      verifiedBusinessRegistration: true,
      minimumYearsExperience: 2,
      minimumWarrantyYears: 2,
      maxDeliveryDays: 14,
      requiredCertifications: ['Business Registration Certificate', 'ISO 9001'],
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
    ...overrides,
  }
}

function makeSampleDetailDto(
  overrides: Partial<TenderDetailResponseDto> = {},
): TenderDetailResponseDto {
  const futureIso = new Date(Date.now() + 10 * 86_400_000).toISOString()
  return {
    id: '11111111-2222-3333-4444-555555555555',
    reference: 'FT-2026-101',
    buyer_organization_id: 'org-uuid-1234',
    title: 'University Laptop Procurement',
    category: 'IT Equipment',
    budget_minor: 250000000,
    currency: 'LKR',
    submission_deadline: futureIso,
    status: 'draft',
    created_at: '2026-12-01T10:00:00Z',
    published_at: null,
    description: 'Supply 10 laptops for a computer laboratory.',
    max_delivery_days: 14,
    evaluation_method: 'lowest_price_eligible',
    rule_version: 1,
    rule_commitment: null,
    frozen_bid_set: null,
    items: [
      {
        id: 'item-uuid-2',
        position: 2,
        product_name: 'Docking Station',
        description: null,
        quantity: 10,
        unit: 'unit',
        required_specifications: { ports: 'USB-C' },
        min_warranty_months: 12,
      },
      {
        id: 'item-uuid-1',
        position: 1,
        product_name: 'Laptop Workstation',
        description: '16-inch laboratory workstation',
        quantity: 10,
        unit: 'unit',
        required_specifications: { min_ram_gb: 16, storage_type: 'SSD' },
        min_warranty_months: 24,
      },
    ],
    criteria: [
      {
        id: 'crit-uuid-1',
        position: 1,
        criterion_type: 'supplier_registration',
        name: 'Business Registration',
        description: null,
        parameters: { credential_type: 'business_registration', require_verified: true },
      },
    ],
    ...overrides,
  }
}

describe('FairTender Integration Stage 2 — Tender Management API', () => {
  afterEach(() => {
    authSession.clearSession()
  })

  it('converts LKR values cleanly to/from integer minor units without floating-point errors', () => {
    assert.equal(rupeesToMinorUnits('100'), 10000)
    assert.equal(rupeesToMinorUnits('25,000'), 2500000)
    assert.equal(rupeesToMinorUnits('2500000'), 250000000)
    assert.equal(rupeesToMinorUnits('19.99'), 1999)
    assert.equal(minorUnitsToRupees(250000000), 2500000)
    assert.equal(minorUnitsToEditableRupeesString(250000050), '2500000.50')
    assert.equal(formatLkrFromMinorUnits(250000000), 'LKR 2,500,000')

    assert.match(validateRupeesInput('0') ?? '', /greater than zero/i)
    assert.match(validateRupeesInput('-100') ?? '', /positive/i)
    assert.match(validateRupeesInput('10.123') ?? '', /precision/i)
    assert.match(
      validateRupeesInput('99999999999999999') ?? '',
      /safe integer/i,
    )
  })

  it('converts warranties and timezone-aware deadlines cleanly against backend bounds', () => {
    assert.equal(yearsToWarrantyMonths(2), 24)
    assert.equal(
      parseItemWarrantyMonths({ minimumWarranty: '3 years', minWarrantyMonths: undefined }, 0),
      36,
    )
    assert.equal(
      parseItemWarrantyMonths({ minimumWarranty: '18 months', minWarrantyMonths: undefined }, 2),
      18,
    )

    const futureLocal = toDateTimeLocalInputValue(
      new Date(Date.now() + 86_400_000).toISOString(),
    )
    const utcIso = toTimezoneAwareIsoUtc(futureLocal)
    assert.ok(utcIso.endsWith('Z'))

    assert.throws(
      () => toTimezoneAwareIsoUtc('2020-01-01T10:00:00Z'),
      /future/i,
    )

    const pastErrors = validateTenderBudgetTimeline(
      makeSampleFormValues({ submissionDeadline: '2020-01-01T10:00' }),
      true,
    )
    assert.match(pastErrors.submissionDeadline ?? '', /future/i)

    const warrantyErrors = validateSupplierRequirements(
      makeSampleFormValues({
        eligibilityRequirements: {
          ...makeSampleFormValues().eligibilityRequirements,
          minimumWarrantyYears: 11,
        },
      }),
      true,
    )
    assert.match(warrantyErrors.minimumWarrantyYears ?? '', /120 months/i)

    const itemErrors = validateTenderItems(
      makeSampleFormValues({
        items: [
          {
            ...makeSampleFormValues().items[0],
            quantity: 1_000_001,
          },
        ],
      }),
      true,
    )
    assert.match(itemErrors.rowErrors['item-local-1']?.quantity ?? '', /1,000,000/)
  })

  it('maps create draft requests strictly using documented fields only', () => {
    const req = mapFormValuesToCreateRequest(makeSampleFormValues())

    assert.equal(req.title, 'University Laptop Procurement')
    assert.equal(req.budget_minor, 250000000)
    assert.equal(req.currency, 'LKR')
    assert.equal(req.evaluation_method, 'lowest_price_eligible')
    assert.equal(req.max_delivery_days, 14)
    assert.equal(req.items[0].product_name, 'Laptop Workstation')
    assert.equal(req.items[0].min_warranty_months, 24)
    assert.equal('id' in req.items[0], false)
    assert.equal('position' in req.items[0], false)
    assert.equal(req.criteria[0].criterion_type, 'supplier_registration')
    assert.equal(req.criteria[1].criterion_type, 'supplier_credential')
    assert.equal(req.criteria[1].name, 'ISO 9001')
    assert.equal('department' in req, false)
    assert.equal('contactPerson' in req, false)
  })

  it('maps TenderSummaryResponse and TenderDetailResponse accurately with nullables and ordered items', () => {
    const summaryDto: TenderSummaryResponseDto = {
      id: 'sum-uuid-1',
      reference: 'FT-2026-200',
      buyer_organization_id: 'org-uuid-1234',
      title: 'Network Switches',
      category: 'Networking',
      budget_minor: 150000000,
      currency: 'LKR',
      submission_deadline: '2026-12-20T12:00:00Z',
      status: 'published',
      created_at: '2026-12-01T08:00:00Z',
      published_at: '2026-12-01T09:00:00Z',
    }

    const mappedSummary = mapTenderSummaryDtoToTender(
      summaryDto,
      'Demo Buyer University',
    )
    assert.equal(mappedSummary.id, 'sum-uuid-1')
    assert.equal(mappedSummary.status, 'Open')
    assert.equal(mappedSummary.maxBudget, 1500000)
    assert.equal(mappedSummary.quotationCount, null)
    assert.equal(mappedSummary.isSummaryOnly, true)

    const detail = mapTenderDetailDtoToTender(
      makeSampleDetailDto(),
      'Colombo Institute of Technology',
    )
    assert.equal(detail.ruleVersion, 1)
    assert.equal(detail.ruleCommitment, null)
    assert.equal(detail.frozenBidSet, null)
    assert.equal(detail.quotationCount, null)
    assert.equal(detail.items[0].id, 'item-uuid-1')
    assert.equal(detail.items[1].id, 'item-uuid-2')
  })

  it('sends Bearer and X-Organization-ID headers, enforces pagination limits, and returns empty lists faithfully', async () => {
    const { client, recorded } = createMockTenderClient(async (req) => {
      if (req.method === 'GET' && req.url === '/tenders') {
        return { status: 200, data: [] }
      }
      if (req.method === 'GET' && req.url.startsWith('/tenders/')) {
        return { status: 404, data: { detail: 'Tender not found.' } }
      }
      return { status: 201, data: makeSampleDetailDto() }
    })

    const api = createTenderApi(client)
    authSession.setTokens({
      access_token: 'tender-access-tok',
      refresh_token: 'tender-refresh-tok',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('org-uuid-1234')

    const list = await api.listTenders({ limit: 500, offset: -5 })
    assert.deepEqual(list, [])
    assert.equal(recorded[0].params?.limit, 100)
    assert.equal(recorded[0].params?.offset, 0)
    assert.equal(recorded[0].headers.authorization, 'Bearer tender-access-tok')
    assert.equal(recorded[0].headers['x-organization-id'], 'org-uuid-1234')

    await assert.rejects(
      () => api.getTenderById('missing-tender-uuid'),
      (err) => isAppApiError(err) && err.details.statusCode === 404,
    )
  })

  it('builds partial PATCH draft updates, preserves item positions, clears max_delivery_days with null, and handles 409 conflicts without retrying', async () => {
    const baseline = mapTenderDetailDtoToTender(makeSampleDetailDto())
    const edited = makeSampleFormValues({
      maxBudget: '2600000',
      items: [
        { ...baseline.items[0], name: 'Updated Laptop Workstation' },
        { ...baseline.items[1] },
        {
          id: 'temp-new-row',
          name: 'USB-C Adapters',
          description: '',
          quantity: 10,
          unit: 'unit',
          technicalSpecifications: 'Adapter pack',
          minimumWarranty: '6 months',
          minWarrantyMonths: 6,
          additionalRequirements: '',
        },
      ],
      eligibilityRequirements: {
        ...baseline.eligibilityRequirements,
        maxDeliveryDays: 0,
      },
    })

    const patchPayload = mapFormValuesToUpdateRequest(edited, baseline)
    assert.equal(patchPayload.expected_rule_version, 1)
    assert.equal(patchPayload.budget_minor, 260000000)
    assert.equal(patchPayload.max_delivery_days, null)
    assert.equal(patchPayload.title, undefined)
    assert.equal(patchPayload.items?.length, 3)
    assert.equal(patchPayload.items?.[0].product_name, 'Updated Laptop Workstation')
    assert.equal('id' in (patchPayload.items?.[0] ?? {}), false)
    assert.equal('position' in (patchPayload.items?.[0] ?? {}), false)

    let patchCalls = 0
    const { client } = createMockTenderClient(async (req) => {
      if (req.method === 'PATCH') {
        patchCalls += 1
        return {
          status: 409,
          data: { detail: 'Stale expected_rule_version; latest revision is 2.' },
        }
      }
      if (req.method === 'POST' && req.url.endsWith('/cancel')) {
        return {
          status: 200,
          data: makeSampleDetailDto({ status: 'cancelled', rule_version: 2 }),
        }
      }
      return { status: 403, data: { detail: 'Forbidden' } }
    })

    const api = createTenderApi(client)
    authSession.setTokens({
      access_token: 'buyer-token',
      refresh_token: 'buyer-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('org-uuid-1234')

    await assert.rejects(
      () => api.updateDraft(baseline.id, patchPayload),
      (err) => {
        assert.ok(isAppApiError(err))
        assert.equal(err.details.statusCode, 409)
        assert.match(extractAuthErrorMessage(err), /Stale expected_rule_version/)
        return true
      },
    )
    assert.equal(patchCalls, 1)

    const cancelPayload = mapCancelTenderRequest(1, 'Procurement cancelled by buyer.')
    assert.deepEqual(cancelPayload, {
      expected_rule_version: 1,
      reason: 'Procurement cancelled by buyer.',
    })
    assert.throws(() => mapCancelTenderRequest(1, 'no'), /3 characters/i)

    const cancelled = await api.cancelDraft(baseline.id, cancelPayload)
    assert.equal(cancelled.status, 'cancelled')
    assert.equal(cancelled.rule_version, 2)
  })
})

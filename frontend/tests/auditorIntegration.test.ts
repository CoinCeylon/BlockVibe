import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { MODULE_CONTRACTS } from '../src/config/moduleContracts'
import { isAppApiError } from '../src/services/api/apiErrors'
import {
  assertAuditorAccess,
  createAuditorApi,
} from '../src/services/api/auditorApiCore'
import { authSession } from '../src/services/api/authSession'
import { createApiClient } from '../src/services/api/httpClientCore'
import type {
  AuditorTenderEventsResponseDto,
  AuditorTenderRecordsResponseDto,
} from '../src/types/auditApi'
import {
  DEFAULT_AUDITOR_EVENTS_LIMIT,
  formatAuditorIntegrationError,
  mapAuditorEventsDtoToPage,
  mapAuditorRecordsDtoToSummary,
  normalizeAuditorEventsPagination,
  redactConfidentialAuditText,
} from '../src/utils/auditorIntegration'

interface RecordedAuditorRequest {
  method: string
  url: string
  headers: Record<string, string>
}

function createMockAuditorTransport() {
  const recorded: RecordedAuditorRequest[] = []
  let nextHandler: (
    req: RecordedAuditorRequest,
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

    const req: RecordedAuditorRequest = {
      method: (config.method ?? 'get').toUpperCase(),
      url: config.url ?? '',
      headers: headersRecord,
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
    api: createAuditorApi(client),
    recorded,
    setHandler(fn: typeof nextHandler) {
      nextHandler = fn
    },
  }
}

function buildAuditorRecordsDto(
  overrides: Partial<AuditorTenderRecordsResponseDto> = {},
): AuditorTenderRecordsResponseDto {
  return {
    tender_id: 'tender-uuid-001',
    reference: 'FT-2026-001',
    tender_status: 'Awarded',
    rule_commitment: 'rule_commit_001',
    frozen_bid_set: 'frozen_set_xyz789',
    accepted_bid_count: 3,
    anchors: [
      {
        anchor_id: 'anc-1',
        anchor_type: 'rule',
        commitment: 'rule_commit_001',
        status: 'confirmed',
        cardano_tx_id: 'a'.repeat(64),
        confirmations: 5,
        network: 'preprod',
        explorer_url: `https://preprod.cardanoscan.io/transaction/${'a'.repeat(64)}`,
      },
      {
        anchor_id: 'anc-2',
        anchor_type: 'bid',
        commitment: 'bid_commit_001',
        status: 'pending',
        cardano_tx_id: null,
        confirmations: 0,
        network: 'preprod',
        explorer_url: null,
      },
      {
        anchor_id: 'anc-3',
        anchor_type: 'frozen_bid_set',
        commitment: 'frozen_set_xyz789',
        status: 'failed',
        cardano_tx_id: null,
        confirmations: null,
        network: 'preprod',
        explorer_url: 'javascript:alert(1)',
      },
    ],
    evaluation: {
      evaluation_id: 'eval-uuid-001',
      status: 'COMPLETED',
      evaluation_method: 'lowest_price_eligible',
      algorithm_version: 'draft-1',
      winner_quotation_id: 'quot-winner-001',
      winner_supplier_organization_id: 'supplier-org-001',
      evaluated_at: '2026-12-12T06:00:00+00:00',
    },
    verification: {
      verification_id: 'ver-uuid-001',
      status: 'VERIFIED',
      verification_source: 'DEMO',
      proof_ref: null,
      selection_status: 'WINNER_SELECTED',
      circuit_version: 'compact-v1',
      network: 'midnight-testnet',
      midnight_tx_id: null,
    },
    contract: {
      contract_id: 'contract-uuid-001',
      reference: 'CTR-FT-2026-001',
      status: 'awarded',
      contract_value_minor: 210_000_000,
      currency: 'LKR',
      authorization_mode: 'DEMO',
      awarded_at: '2026-12-12T07:00:00+00:00',
    },
    escrow: {
      escrow_id: 'escrow-uuid-001',
      status: 'LOCKED',
      operation_state: 'COMPLETED',
      amount_lovelace: 5_000_000,
      network: 'preprod',
      lock_tx_id: 'b'.repeat(64),
      release_tx_id: null,
      refund_tx_id: null,
      confirmations: 4,
      explorer_url: `https://preprod.cardanoscan.io/transaction/${'b'.repeat(64)}`,
    },
    ...overrides,
  }
}

function buildAuditorEventsDto(
  overrides: Partial<AuditorTenderEventsResponseDto> = {},
): AuditorTenderEventsResponseDto {
  return {
    items: [
      {
        event_id: 'evt-1',
        tender_id: 'tender-uuid-001',
        event_type: 'RULE_ANCHORED',
        category: 'Anchor',
        outcome: 'success',
        actor: 'buyer-org-001',
        timestamp: '2026-12-12T05:00:00+00:00',
        summary: 'Published rule commitment anchored on Preprod.',
        reference: 'FT-2026-001',
        cardano_tx_id: 'a'.repeat(64),
        explorer_url: `https://preprod.cardanoscan.io/transaction/${'a'.repeat(64)}`,
      },
      {
        event_id: 'evt-2',
        tender_id: 'tender-uuid-001',
        event_type: 'BID_ANCHOR_PENDING',
        category: 'Anchor',
        outcome: 'pending',
        actor: 'system',
        timestamp: '2026-12-12T05:10:00+00:00',
        summary: 'Waiting for Cardano anchor confirmations.',
      },
      {
        event_id: 'evt-3',
        tender_id: 'tender-uuid-001',
        event_type: 'PRIVATE_LEAK_GUARD',
        category: 'Verification',
        outcome: 'failure',
        actor: 'system',
        timestamp: '2026-12-12T05:15:00+00:00',
        summary: 'Attempted exposure with salt=12345 and unit_price_minor.',
      },
    ],
    limit: 50,
    offset: 0,
    ...overrides,
  }
}

afterEach(() => {
  authSession.clearSession()
})

describe('Auditor Integration Mapping, Anchors, Nullable Evidence & Confidentiality', () => {
  it('documents VITE_ENABLE_AUDITOR_INTEGRATION=false and normalizes pagination bounds cleanly', () => {
    assert.deepEqual(normalizeAuditorEventsPagination(), {
      limit: DEFAULT_AUDITOR_EVENTS_LIMIT,
      offset: 0,
    })
    assert.deepEqual(
      normalizeAuditorEventsPagination({ limit: 500, offset: -10 }),
      { limit: 100, offset: 0 },
    )

    const envExamplePath = path.resolve(process.cwd(), '.env.example')
    const envExampleContent = fs.readFileSync(envExamplePath, 'utf8')
    assert.match(envExampleContent, /^VITE_ENABLE_AUDITOR_INTEGRATION=false$/m)
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /VITE_ENABLE_AUDITOR_INTEGRATION=false/,
    )
    assert.match(
      MODULE_CONTRACTS.backend.missingContractNote,
      /GET \/auditor\/tenders\/\{id\}\/records/,
    )
  })

  it('maps rule/bid/frozen anchors (pending/confirmed/failed), sanitized explorer URLs, nullable evidence, and confidential redaction', () => {
    const mapped = mapAuditorRecordsDtoToSummary(buildAuditorRecordsDto(), {
      isEndpointEnabled: true,
    })

    assert.equal(mapped.anchors.length, 3)
    assert.deepEqual(
      mapped.anchors.map((a) => [a.anchorType, a.status, a.explorerUrl !== null]),
      [
        ['rule', 'confirmed', true],
        ['bid', 'pending', false],
        ['frozen_bid_set', 'failed', false],
      ],
    )
    assert.equal(mapped.verification?.isDemoAuthorized, true)
    assert.equal(mapped.contract?.contractValueLkr, 2_100_000)
    assert.equal(
      mapped.escrow?.amountAdaDisplay,
      '5 test ADA (5,000,000 lovelace)',
    )

    const nullableMapped = mapAuditorRecordsDtoToSummary(
      buildAuditorRecordsDto({
        rule_commitment: null,
        frozen_bid_set: null,
        accepted_bid_count: null,
        anchors: [],
        evaluation: null,
        verification: null,
        contract: null,
        escrow: null,
      }),
    )
    assert.equal(nullableMapped.anchors.length, 0)
    assert.equal(nullableMapped.evaluation, null)
    assert.equal(nullableMapped.verification, null)
    assert.equal(nullableMapped.contract, null)
    assert.equal(nullableMapped.escrow, null)

    const page = mapAuditorEventsDtoToPage(buildAuditorEventsDto())
    assert.deepEqual(
      page.items.map((i) => i.outcome),
      ['success', 'pending', 'failure'],
    )
    assert.match(page.items[2].description, /\[Redacted: confidential payload/i)
    assert.equal(
      redactConfidentialAuditText('Normal audit milestone completed.'),
      'Normal audit milestone completed.',
    )
  })
})

describe('Auditor Mocked API Transport, Role Isolation & 401/403/404/503 Handling', () => {
  it('calls GET records and paginated GET events strictly as organization-scoped auditor (read-only)', async () => {
    authSession.setTokens({
      access_token: 'auditor-token-001',
      refresh_token: 'auditor-refresh-001',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('auditor-org-uuid')

    assert.equal(
      assertAuditorAccess('auditor', 'auditor-org-uuid'),
      'auditor-org-uuid',
    )
    assert.throws(
      () => assertAuditorAccess('buyer', 'buyer-org-uuid'),
      /Only authorized, organization-scoped auditor accounts/,
    )
    assert.throws(
      () => assertAuditorAccess('auditor', null),
      /X-Organization-ID/,
    )

    const { api, recorded, setHandler } = createMockAuditorTransport()
    setHandler(async (req) => {
      if (req.url.includes('/records')) {
        return { status: 200, data: buildAuditorRecordsDto() }
      }
      return { status: 200, data: buildAuditorEventsDto({ limit: 25, offset: 50 }) }
    })

    const records = await api.getTenderAuditRecords('tender-uuid-001')
    assert.equal(records.tender_id, 'tender-uuid-001')
    assert.equal(recorded[0].method, 'GET')
    assert.equal(recorded[0].url, '/auditor/tenders/tender-uuid-001/records')
    assert.equal(recorded[0].headers.authorization, 'Bearer auditor-token-001')
    assert.equal(recorded[0].headers['x-organization-id'], 'auditor-org-uuid')

    const events = await api.getTenderAuditEvents('tender-uuid-001', {
      limit: 25,
      offset: 50,
    })
    assert.equal(events.limit, 25)
    assert.equal(events.offset, 50)
    assert.equal(recorded[1].method, 'GET')
    assert.equal(
      recorded[1].url,
      '/auditor/tenders/tender-uuid-001/events?limit=25&offset=50',
    )
  })

  it('maps 401, 403, 404, and 503 auditor errors cleanly', async () => {
    authSession.setTokens({
      access_token: 'auditor-token-001',
      refresh_token: 'auditor-refresh-001',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('auditor-org-uuid')

    const { api, setHandler } = createMockAuditorTransport()

    for (const [status, pattern] of [
      [401, /HTTP 401/],
      [403, /HTTP 403/],
      [404, /HTTP 404/],
      [503, /HTTP 503/],
    ] as const) {
      setHandler(async () => ({
        status,
        data: { detail: `Error ${status}` },
      }))

      let caught: unknown
      try {
        await api.getTenderAuditRecords('tender-uuid-001')
      } catch (err) {
        caught = err
      }

      assert.ok(isAppApiError(caught))
      assert.match(formatAuditorIntegrationError(caught, 'Fallback'), pattern)
    }
  })
})

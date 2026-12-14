import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import type { AxiosAdapter, InternalAxiosRequestConfig } from 'axios'
import { createApiClient } from '../src/services/api/httpClientCore'
import { isAppApiError } from '../src/services/api/apiErrors'
import { createAuthApi } from '../src/services/api/authApiCore'
import { authSession } from '../src/services/api/authSession'
import { extractAuthErrorMessage } from '../src/utils/authErrors'
import {
  mapAuthMeToUser,
  mapLoginRequest,
  mapOnboardingRequest,
  mapProfileUpdateRequest,
  mapRegisterRequest,
  selectVerifiedMembership,
} from '../src/utils/authMappers'
import { normalizeEndpointPathWithBase } from '../src/config/moduleContracts'
import { validateIntegrationRegistration } from '../src/utils/validators'
import type {
  AuthContextResponse,
  AuthMeResponse,
  AuthTokenResponse,
} from '../src/types/authApi'

interface RecordedRequest {
  method: string
  url: string
  baseURL?: string
  withCredentials?: boolean
  headers: Record<string, string>
  data: unknown
}

function createMockClient(
  handler: (
    req: RecordedRequest,
    rawConfig: InternalAxiosRequestConfig,
  ) => Promise<{ status: number; data: unknown }>,
) {
  const recorded: RecordedRequest[] = []

  const adapter: AxiosAdapter = async (config) => {
    const headersRecord: Record<string, string> = {}
    const rawHeaders = config.headers?.toJSON?.() ?? {}
    for (const [key, val] of Object.entries(rawHeaders)) {
      if (val !== undefined && val !== null) {
        headersRecord[key.toLowerCase()] = String(val)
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
      baseURL: config.baseURL,
      withCredentials: config.withCredentials,
      headers: headersRecord,
      data: parsedData,
    }
    recorded.push(req)

    const result = await handler(req, config)
    if (result.status >= 400) {
      const { AxiosError } = await import('axios')
      throw new AxiosError(
        `Request failed with status ${result.status}`,
        'ERR_BAD_REQUEST',
        config,
        null,
        {
          status: result.status,
          statusText: 'Error',
          headers: {},
          config,
          data: result.data,
        },
      )
    }

    return {
      status: result.status,
      statusText: 'OK',
      headers: {},
      config,
      data: result.data,
    }
  }

  const client = createApiClient({
    getBaseUrl: () => 'http://127.0.0.1:8000/api/v1',
    defaultTimeoutMs: 5000,
    adapter,
  })

  return { client, recorded }
}

describe('FairTender Integration Stage 1 — Authentication Contracts & Session Security', () => {
  afterEach(() => {
    authSession.clearSession()
  })

  it('maps login & registration requests cleanly with email confirmation and 12-char password validation', () => {
    const loginPayload = mapLoginRequest(
      ' fairtender.buyer@example.com ',
      'secret-pass-value',
    )
    assert.deepEqual(loginPayload, {
      email: 'fairtender.buyer@example.com',
      password: 'secret-pass-value',
    })

    const registerPayload = mapRegisterRequest(
      ' NEW.USER@EXAMPLE.COM ',
      'LongEnoughPass123!',
    )
    assert.deepEqual(registerPayload, {
      email: 'new.user@example.com',
      password: 'LongEnoughPass123!',
    })
    assert.equal('role' in registerPayload, false)
    assert.equal('organization_id' in registerPayload, false)

    const shortPwErrors = validateIntegrationRegistration({
      email: 'new.user@example.com',
      password: 'short',
      confirmPassword: 'short',
      acceptedTerms: true,
      acceptedPrivacy: true,
    })
    assert.match(shortPwErrors.password ?? '', /12 characters/i)
  })

  it('handles null profile, empty memberships, onboarding_required, and multi-membership role mapping without fake data', () => {
    const newAccountMe: AuthMeResponse = {
      user_id: 'uuid-user-new',
      email: 'newbuyer@example.com',
      profile: null,
      memberships: [],
      onboarding_required: true,
    }

    const mappedPending = mapAuthMeToUser(newAccountMe)
    assert.equal(mappedPending.id, 'uuid-user-new')
    assert.equal(mappedPending.fullName, 'newbuyer')
    assert.equal(mappedPending.phone, '')
    assert.equal(mappedPending.onboardingRequired, true)
    assert.equal(mappedPending.organizationId, null)
    assert.equal(mappedPending.organizationName, 'Onboarding Required')
    assert.equal(mappedPending.isDemoAccount, false)

    const multiMe: AuthMeResponse = {
      user_id: 'uuid-user-multi',
      email: 'fairtender.auditor@example.com',
      profile: {
        full_name: 'Amaya Auditor',
        phone: '+94112223344',
        avatar_url: null,
      },
      memberships: [
        {
          organization_id: 'org-buyer-1',
          organization_name: 'University A',
          organization_type: 'buyer',
          role: 'buyer',
        },
        {
          organization_id: 'org-auditor-2',
          organization_name: 'Civic Oversight Audit',
          organization_type: 'auditor',
          role: 'auditor',
        },
      ],
      onboarding_required: false,
    }

    const auditorContext: AuthContextResponse = {
      user_id: 'uuid-user-multi',
      organization_id: 'org-auditor-2',
      organization_name: 'Civic Oversight Audit',
      organization_type: 'auditor',
      role: 'auditor',
    }

    const mappedAuditor = mapAuthMeToUser(multiMe, auditorContext)
    assert.equal(mappedAuditor.role, 'auditor')
    assert.equal(mappedAuditor.organizationId, 'org-auditor-2')
    assert.equal(mappedAuditor.organizationName, 'Civic Oversight Audit')
    assert.equal(mappedAuditor.memberships?.length, 2)

    assert.equal(
      selectVerifiedMembership(mappedAuditor.memberships ?? [], 'unlisted-org')?.organizationId,
      'org-buyer-1',
    )

    assert.throws(() =>
      mapOnboardingRequest({
        fullName: 'Test User',
        organizationName: 'Fake Audit',
        // @ts-expect-error verifying runtime enforcement against self-assigning auditor
        organizationType: 'auditor',
      }),
    )
  })

  it('sends Bearer Authorization and X-Organization-ID headers properly and disables withCredentials & /api/v1 duplication', async () => {
    assert.equal(
      normalizeEndpointPathWithBase('/api/v1/auth/me', 'http://127.0.0.1:8000/api/v1'),
      '/auth/me',
    )

    const { client, recorded } = createMockClient(async (req) => {
      if (req.url === '/auth/context') {
        return {
          status: 200,
          data: {
            user_id: 'uuid-u1',
            organization_id: 'uuid-org-1',
            organization_name: 'Demo Buyer Org',
            organization_type: 'buyer',
            role: 'buyer',
          },
        }
      }
      if (req.url === '/tenders') {
        return { status: 200, data: [] }
      }
      return {
        status: 200,
        data: {
          user_id: 'uuid-u1',
          email: 'fairtender.buyer@example.com',
          profile: { full_name: 'Buyer One', phone: null, avatar_url: null },
          memberships: [],
          onboarding_required: false,
        },
      }
    })

    const api = createAuthApi(client)
    authSession.setTokens({
      access_token: 'access-token-1',
      refresh_token: 'refresh-token-1',
      token_type: 'bearer',
      expires_in: 1800,
    })

    await api.getCurrentUser()
    await api.getOrganizationContext('uuid-org-1')
    authSession.setActiveOrganizationId('uuid-org-1')
    await client.get('/tenders', { includeOrganizationHeader: true })

    assert.equal(recorded[0].withCredentials, false)
    assert.equal(recorded[0].headers.authorization, 'Bearer access-token-1')
    assert.equal(recorded[0].headers['x-organization-id'], undefined)

    assert.equal(recorded[1].headers.authorization, 'Bearer access-token-1')
    assert.equal(recorded[1].headers['x-organization-id'], 'uuid-org-1')

    assert.equal(recorded[2].headers.authorization, 'Bearer access-token-1')
    assert.equal(recorded[2].headers['x-organization-id'], 'uuid-org-1')
  })

  it('prevents concurrent refresh requests via single-flight refresh, replaces both tokens using actual expires_in, and retries safe GET once', async () => {
    let refreshCallCount = 0
    let meAttempts = 0
    let contextAttempts = 0

    const { client } = createMockClient(async (req) => {
      if (req.url === '/auth/refresh') {
        refreshCallCount += 1
        await new Promise((r) => setTimeout(r, 20))
        const body = req.data as { refresh_token: string }
        assert.equal(body.refresh_token, 'initial-refresh')
        const nextTokens: AuthTokenResponse = {
          access_token: 'fresh-access-token',
          refresh_token: 'fresh-refresh-token',
          token_type: 'bearer',
          expires_in: 7200,
        }
        return { status: 200, data: nextTokens }
      }

      if (req.url === '/auth/me') {
        meAttempts += 1
        if (req.headers.authorization !== 'Bearer fresh-access-token') {
          return { status: 401, data: { detail: 'Token expired' } }
        }
        return {
          status: 200,
          data: {
            user_id: 'u1',
            email: 'buyer@example.com',
            profile: { full_name: 'Buyer', phone: null, avatar_url: null },
            memberships: [],
            onboarding_required: false,
          },
        }
      }

      if (req.url === '/auth/context') {
        contextAttempts += 1
        if (req.headers.authorization !== 'Bearer fresh-access-token') {
          return { status: 401, data: { detail: 'Token expired' } }
        }
        return {
          status: 200,
          data: {
            user_id: 'u1',
            organization_id: 'org-1',
            organization_name: 'Org 1',
            organization_type: 'buyer',
            role: 'buyer',
          },
        }
      }

      return { status: 404, data: { detail: 'Not found' } }
    })

    const api = createAuthApi(client)
    client.registerTokenRefreshHandler(async () => {
      await authSession.runSingleFlightRefresh((token) =>
        api.refresh({ refresh_token: token }),
      )
      return true
    })

    authSession.setTokens({
      access_token: 'expired-access',
      refresh_token: 'initial-refresh',
      token_type: 'bearer',
      expires_in: 600,
    })

    const [me, ctx] = await Promise.all([
      api.getCurrentUser(),
      api.getOrganizationContext('org-1'),
    ])

    assert.equal(me.user_id, 'u1')
    assert.equal(ctx.organization_id, 'org-1')
    assert.equal(refreshCallCount, 1)
    assert.equal(meAttempts, 2)
    assert.equal(contextAttempts, 2)
    assert.equal(authSession.getAccessToken(), 'fresh-access-token')
    assert.equal(authSession.getRefreshToken(), 'fresh-refresh-token')
    assert.ok((authSession.getExpiresAtMs() ?? 0) > Date.now() + 7000 * 1000)
  })

  it('clears session and invokes unauthorized handler on refresh failure, never treats 403 as expired, and never retries unsafe mutations', async () => {
    let unauthorizedTriggered = 0
    let refreshAttempted = 0
    let patchAttempts = 0

    const { client } = createMockClient(async (req) => {
      if (req.url === '/auth/context') {
        return { status: 403, data: { detail: 'Insufficient permissions' } }
      }
      if (req.url === '/auth/profile') {
        patchAttempts += 1
        return { status: 401, data: { detail: 'Token expired' } }
      }
      if (req.url === '/auth/refresh') {
        refreshAttempted += 1
        return { status: 401, data: { detail: 'Refresh token revoked' } }
      }
      if (req.url === '/auth/me') {
        return { status: 401, data: { detail: 'Expired access token' } }
      }
      return { status: 500, data: { detail: 'Unexpected' } }
    })

    const api = createAuthApi(client)
    client.registerUnauthorizedHandler(() => {
      unauthorizedTriggered += 1
    })
    client.registerTokenRefreshHandler(async () => {
      try {
        await authSession.runSingleFlightRefresh((token) =>
          api.refresh({ refresh_token: token }),
        )
        return true
      } catch {
        return false
      }
    })

    authSession.setTokens({
      access_token: 'valid-token',
      refresh_token: 'refresh-token',
      token_type: 'bearer',
      expires_in: 3600,
    })

    // 403 must NOT trigger refresh or unauthorized logout
    await assert.rejects(() => api.getOrganizationContext('forbidden-org'), (err) => {
      assert.ok(isAppApiError(err))
      assert.equal(err.details.statusCode, 403)
      return true
    })
    assert.equal(refreshAttempted, 0)
    assert.equal(unauthorizedTriggered, 0)
    assert.equal(authSession.hasTokens(), true)

    // Unsafe PATCH /auth/profile receiving 401 must NOT auto-retry
    await assert.rejects(
      () => api.updateProfile({ full_name: 'Updated Name' }),
      (err) => {
        assert.ok(isAppApiError(err))
        assert.equal(err.details.statusCode, 401)
        return true
      },
    )
    assert.equal(patchAttempts, 1)
    assert.equal(unauthorizedTriggered, 1)
    assert.equal(authSession.hasTokens(), false)

    // GET /auth/me with refresh failure clears session & redirects once without loop
    authSession.setTokens({
      access_token: 'expired-2',
      refresh_token: 'revoked-refresh',
      token_type: 'bearer',
      expires_in: 3600,
    })
    await assert.rejects(() => api.getCurrentUser())
    assert.equal(refreshAttempted, 1)
    assert.equal(unauthorizedTriggered, 2)
    assert.equal(authSession.hasTokens(), false)
  })

  it('prevents stale in-flight refresh responses from restoring a logged-out session and isolates wallet listeners', async () => {
    let walletResetEvents = 0
    const unsubscribe = authSession.subscribeSessionCleared(() => {
      walletResetEvents += 1
    })

    authSession.setTokens({
      access_token: 'a1',
      refresh_token: 'r1',
      token_type: 'bearer',
      expires_in: 3600,
    })
    authSession.setActiveOrganizationId('org-a')

    const pendingRefresh = authSession.runSingleFlightRefresh(async () => {
      await new Promise((r) => setTimeout(r, 30))
      return {
        access_token: 'stale-new-access',
        refresh_token: 'stale-new-refresh',
        token_type: 'bearer',
        expires_in: 3600,
      }
    })

    // Logout occurs before refresh finishes
    authSession.clearSession()

    await assert.rejects(() => pendingRefresh, /cleared/i)
    assert.equal(authSession.getAccessToken(), null)
    assert.equal(authSession.getRefreshToken(), null)
    assert.equal(authSession.getActiveOrganizationId(), null)
    assert.equal(walletResetEvents, 1)
    unsubscribe()
  })

  it('validates PATCH /auth/profile payloads and extracts FastAPI documented HTTP error details cleanly', async () => {
    assert.deepEqual(
      mapProfileUpdateRequest({ fullName: ' Nadia Perera ', phone: '  ' }),
      { full_name: 'Nadia Perera', phone: null },
    )
    assert.throws(() => mapProfileUpdateRequest({ fullName: '   ' }))
    assert.throws(() => mapProfileUpdateRequest({}))

    const { client } = createMockClient(async (req) => {
      if (req.url === '/auth/onboarding') {
        return {
          status: 409,
          data: { detail: 'Onboarding has already been completed.' },
        }
      }
      return {
        status: 422,
        data: {
          detail: [
            {
              loc: ['body', 'password'],
              msg: 'String should have at least 12 characters',
              type: 'string_too_short',
            },
          ],
        },
      }
    })

    const api = createAuthApi(client)

    await assert.rejects(
      () =>
        api.completeOnboarding({
          full_name: 'Buyer',
          organization_name: 'Org',
          organization_type: 'buyer',
          phone: null,
          registration_number: null,
        }),
      (err) => {
        assert.equal(
          extractAuthErrorMessage(err),
          'Onboarding has already been completed.',
        )
        return true
      },
    )

    await assert.rejects(
      () =>
        api.register({
          email: 'user@example.com',
          password: 'short',
        }),
      (err) => {
        assert.equal(
          extractAuthErrorMessage(err),
          'String should have at least 12 characters',
        )
        return true
      },
    )
  })
})

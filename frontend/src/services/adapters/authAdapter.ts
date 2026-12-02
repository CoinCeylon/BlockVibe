import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { ENV_CONFIG } from '../../config/env'
import { isIntegrationMode } from '../../config/featureFlags'
import type {
  AuthUser,
  LoginCredentials,
  RegistrationDraft,
  VerifiedOrganizationMembership,
} from '../../types/auth'
import type {
  AuthOnboardingRequest,
  AuthProfileUpdateRequest,
  RegistrationSubmitResult,
} from '../../types/authApi'
import type { UserRole } from '../../types/common'
import {
  mapAuthContextToMembership,
  mapAuthMeToUser,
  mapLoginRequest,
  mapOnboardingRequest,
  mapProfileUpdateRequest,
  mapRegisterRequest,
  selectVerifiedMembership,
} from '../../utils/authMappers'
import { isValidEmail } from '../../utils/validators'
import { AppApiError, createModuleNotConfiguredError } from '../api/apiErrors'
import { authApi } from '../api/authApi'
import { authSession } from '../api/authSession'
import {
  clearDemoSession,
  getStoredDemoSession,
  registerDemoAccount,
  signInAsDemoRole,
  signInWithDemoCredentials,
} from '../authService'

function assertBackendAuthConfigured(): void {
  const contract = MODULE_CONTRACTS.backend
  if (!ENV_CONFIG.apiBaseUrl || !contract.contractConfirmed) {
    throw createModuleNotConfiguredError(
      'backend',
      'Integration Mode is active, but VITE_API_BASE_URL or the backend authentication contract is not configured.',
    )
  }
}

async function resolveAuthenticatedBackendUser(
  preferredOrganizationId?: string | null,
  signal?: AbortSignal,
): Promise<AuthUser> {
  const me = await authApi.getCurrentUser(signal)
  const initialUser = mapAuthMeToUser(me)

  if (me.onboarding_required || initialUser.memberships?.length === 0) {
    authSession.setActiveOrganizationId(null)
    return initialUser
  }

  const targetMembership = selectVerifiedMembership(
    initialUser.memberships ?? [],
    preferredOrganizationId ?? authSession.getActiveOrganizationId(),
  )

  if (!targetMembership) {
    authSession.setActiveOrganizationId(null)
    return initialUser
  }

  const context = await authApi.getOrganizationContext(
    targetMembership.organizationId,
    signal,
  )
  authSession.setActiveOrganizationId(context.organization_id)
  return mapAuthMeToUser(me, context)
}

/**
 * Authentication adapter boundary:
 * - Demo Mode: uses local demo accounts (authService.ts).
 * - Integration Mode: uses FastAPI authentication endpoints with strictly in-memory tokens
 *   and never falls back silently to demo users.
 */
export const authAdapter = {
  getActiveSession(): AuthUser | null {
    if (isIntegrationMode()) {
      // Stage 1 uses strictly in-memory tokens; page reload starts unauthenticated.
      return null
    }
    return getStoredDemoSession()
  },

  async login(
    credentials: LoginCredentials,
    signal?: AbortSignal,
  ): Promise<AuthUser> {
    if (!isIntegrationMode()) {
      return signInWithDemoCredentials(credentials)
    }

    assertBackendAuthConfigured()

    const payload = mapLoginRequest(credentials.email, credentials.password)
    const tokenResponse = await authApi.login(payload, signal)
    authSession.setTokens(tokenResponse)

    try {
      return await resolveAuthenticatedBackendUser(null, signal)
    } catch (error) {
      authSession.clearSession()
      throw error
    }
  },

  async loginAsDemoRole(role: UserRole, email?: string): Promise<AuthUser> {
    if (isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'One-click Demo Role sign-in is disabled in Integration Mode.',
      )
    }
    return signInAsDemoRole(role, email)
  },

  async register(
    draft: RegistrationDraft,
    signal?: AbortSignal,
  ): Promise<RegistrationSubmitResult> {
    if (!isIntegrationMode()) {
      const created = await registerDemoAccount(draft)
      return {
        requiresEmailConfirmation: false,
        message: 'Demo account activated for the current browser session.',
        user: created,
      }
    }

    assertBackendAuthConfigured()

    if (!isValidEmail(draft.email)) {
      throw new AppApiError({
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid email address.',
        statusCode: 422,
        moduleName: 'Backend Auth',
        retryable: false,
      })
    }

    if (draft.password.length < 12) {
      throw new AppApiError({
        code: 'VALIDATION_ERROR',
        message: 'Registration password must be at least 12 characters.',
        statusCode: 422,
        moduleName: 'Backend Auth',
        retryable: false,
      })
    }

    const payload = mapRegisterRequest(draft.email, draft.password)
    const response = await authApi.register(payload, signal)

    // Public registration requires email confirmation and never auto-authenticates.
    return {
      requiresEmailConfirmation: true,
      message: response.message,
      user: null,
    }
  },

  async completeOnboarding(
    payload: AuthOnboardingRequest,
    signal?: AbortSignal,
  ): Promise<AuthUser> {
    if (!isIntegrationMode()) {
      throw createModuleNotConfiguredError(
        'backend',
        'Backend onboarding is only used in Integration Mode.',
      )
    }

    assertBackendAuthConfigured()

    const sanitizedPayload = mapOnboardingRequest({
      fullName: payload.full_name,
      organizationName: payload.organization_name,
      organizationType: payload.organization_type,
      phone: payload.phone,
      registrationNumber: payload.registration_number,
    })

    const created = await authApi.completeOnboarding(sanitizedPayload, signal)
    return resolveAuthenticatedBackendUser(created.organization_id, signal)
  },

  async refreshCurrentUser(
    preferredOrganizationId?: string | null,
    signal?: AbortSignal,
  ): Promise<AuthUser> {
    if (!isIntegrationMode()) {
      const demoUser = getStoredDemoSession()
      if (!demoUser) {
        throw new Error('No active demo session found.')
      }
      return demoUser
    }

    assertBackendAuthConfigured()
    return resolveAuthenticatedBackendUser(preferredOrganizationId, signal)
  },

  async selectOrganization(
    organizationId: string,
    verifiedMemberships: VerifiedOrganizationMembership[],
    signal?: AbortSignal,
  ): Promise<VerifiedOrganizationMembership> {
    if (!isIntegrationMode()) {
      const match = verifiedMemberships.find(
        (m) => m.organizationId === organizationId,
      )
      if (!match) {
        throw new AppApiError({
          code: 'FORBIDDEN',
          message: 'Organization is not in verified memberships.',
          statusCode: 403,
          moduleName: 'Backend Auth',
          retryable: false,
        })
      }
      return match
    }

    assertBackendAuthConfigured()

    const isVerified = verifiedMemberships.some(
      (membership) => membership.organizationId === organizationId,
    )
    if (!isVerified) {
      throw new AppApiError({
        code: 'FORBIDDEN',
        message: 'Selected organization is not a verified membership for this user.',
        statusCode: 403,
        moduleName: 'Backend Auth',
        retryable: false,
      })
    }

    const context = await authApi.getOrganizationContext(organizationId, signal)
    authSession.setActiveOrganizationId(context.organization_id)
    return mapAuthContextToMembership(context)
  },

  async updateProfile(
    payload: AuthProfileUpdateRequest,
    currentUser: AuthUser,
    signal?: AbortSignal,
  ): Promise<AuthUser> {
    const cleanPayload = mapProfileUpdateRequest({
      fullName: payload.full_name,
      phone: payload.phone,
    })

    if (!isIntegrationMode()) {
      const updatedDemo: AuthUser = {
        ...currentUser,
        fullName: cleanPayload.full_name ?? currentUser.fullName,
        phone:
          cleanPayload.phone !== undefined
            ? cleanPayload.phone ?? ''
            : currentUser.phone,
      }
      try {
        window.sessionStorage.setItem(
          'fairtender_demo_session_user',
          JSON.stringify(updatedDemo),
        )
      } catch {
        // Ignore storage errors
      }
      return updatedDemo
    }

    assertBackendAuthConfigured()
    const updated = await authApi.updateProfile(cleanPayload, signal)

    return {
      ...currentUser,
      fullName: updated.full_name?.trim() || currentUser.fullName,
      phone: updated.phone ?? '',
      avatarUrl: updated.avatar_url ?? null,
    }
  },

  async refreshTokens(signal?: AbortSignal): Promise<boolean> {
    if (!isIntegrationMode() || !authSession.getRefreshToken()) {
      return false
    }

    try {
      await authSession.runSingleFlightRefresh((refreshToken) =>
        authApi.refresh({ refresh_token: refreshToken }, signal),
      )
      return true
    } catch {
      return false
    }
  },

  async logout(signal?: AbortSignal): Promise<{ serverLogoutError: string | null }> {
    const tokenBeforeClear = authSession.getAccessToken()
    authSession.clearSession()

    if (!isIntegrationMode()) {
      clearDemoSession()
      return { serverLogoutError: null }
    }

    if (!tokenBeforeClear) {
      return { serverLogoutError: null }
    }

    try {
      await authApi.logout(tokenBeforeClear, signal)
      return { serverLogoutError: null }
    } catch (error) {
      return {
        serverLogoutError:
          error instanceof Error
            ? error.message
            : 'Unable to notify backend logout endpoint.',
      }
    }
  },
}

import { MODULE_CONTRACTS } from '../../config/apiConfig'
import { ENV_CONFIG } from '../../config/env'
import { isIntegrationMode } from '../../config/featureFlags'
import { apiClient } from '../api/apiClient'
import { createModuleNotConfiguredError } from '../api/apiErrors'
import {
  clearDemoSession,
  getStoredDemoSession,
  registerDemoAccount,
  signInAsDemoRole,
  signInWithDemoCredentials,
} from '../authService'
import type {
  AuthUser,
  LoginCredentials,
  RegistrationDraft,
} from '../../types/auth'
import type { UserRole } from '../../types/common'

/**
 * Auth adapter boundary:
 * - In Demo Mode: delegates to local demo authentication.
 * - In Integration Mode: requires confirmed FastAPI authentication endpoints (without assuming JWT vs cookie session)
 *   and never falls back silently to demo accounts.
 */
export const authAdapter = {
  getActiveSession(): AuthUser | null {
    if (isIntegrationMode()) {
      // Integration sessions must come from verified backend session state, never demo storage.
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

    const contract = MODULE_CONTRACTS.backend
    if (!ENV_CONFIG.apiBaseUrl || !contract.contractConfirmed) {
      throw createModuleNotConfiguredError(
        'backend',
        'Integration Mode is active, but the backend authentication endpoint and session schema have not been confirmed in backend/.',
      )
    }

    return apiClient.post<AuthUser, Omit<LoginCredentials, 'rememberDemoEmail'>>(
      contract.confirmedHealthPath ?? '',
      {
        email: credentials.email.trim(),
        password: credentials.password,
      },
      { signal },
      'Backend Auth',
    )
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
  ): Promise<AuthUser> {
    if (!isIntegrationMode()) {
      return registerDemoAccount(draft)
    }

    const contract = MODULE_CONTRACTS.backend
    if (!ENV_CONFIG.apiBaseUrl || !contract.contractConfirmed) {
      throw createModuleNotConfiguredError(
        'backend',
        'Integration Mode is active, but the backend registration endpoint has not been confirmed in backend/.',
      )
    }

    return apiClient.post<AuthUser, RegistrationDraft>(
      contract.confirmedHealthPath ?? '',
      draft,
      { signal },
      'Backend Auth',
    )
  },

  logout(): void {
    clearDemoSession()
  },
}

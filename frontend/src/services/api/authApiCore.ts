import type {
  AuthContextResponse,
  AuthLoginRequest,
  AuthMeResponse,
  AuthOnboardingRequest,
  AuthOnboardingResponse,
  AuthProfileUpdateRequest,
  AuthProfileUpdateResponse,
  AuthRefreshRequest,
  AuthRegisterRequest,
  AuthRegisterResponse,
  AuthTokenResponse,
} from '../../types/authApi'
import type { HttpClientInstance } from './httpClientCore'

const MODULE_NAME = 'Backend Auth'

export function createAuthApi(
  client: Pick<HttpClientInstance, 'get' | 'post' | 'patch'>,
) {
  return {
    register(
      payload: AuthRegisterRequest,
      signal?: AbortSignal,
    ): Promise<AuthRegisterResponse> {
      return client.post<AuthRegisterResponse, AuthRegisterRequest>(
        '/auth/register',
        payload,
        {
          signal,
          skipAuthHeaders: true,
          skipAuthRefresh: true,
        },
        MODULE_NAME,
      )
    },

    login(
      payload: AuthLoginRequest,
      signal?: AbortSignal,
    ): Promise<AuthTokenResponse> {
      return client.post<AuthTokenResponse, AuthLoginRequest>(
        '/auth/login',
        payload,
        {
          signal,
          skipAuthHeaders: true,
          skipAuthRefresh: true,
        },
        MODULE_NAME,
      )
    },

    refresh(
      payload: AuthRefreshRequest,
      signal?: AbortSignal,
    ): Promise<AuthTokenResponse> {
      return client.post<AuthTokenResponse, AuthRefreshRequest>(
        '/auth/refresh',
        payload,
        {
          signal,
          skipAuthHeaders: true,
          skipAuthRefresh: true,
        },
        MODULE_NAME,
      )
    },

    logout(accessToken: string, signal?: AbortSignal): Promise<void> {
      return client.post<void, undefined>(
        '/auth/logout',
        undefined,
        {
          signal,
          skipAuthHeaders: true,
          skipAuthRefresh: true,
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
        MODULE_NAME,
      )
    },

    getCurrentUser(signal?: AbortSignal): Promise<AuthMeResponse> {
      return client.get<AuthMeResponse>(
        '/auth/me',
        {
          signal,
          includeOrganizationHeader: false,
        },
        MODULE_NAME,
      )
    },

    completeOnboarding(
      payload: AuthOnboardingRequest,
      signal?: AbortSignal,
    ): Promise<AuthOnboardingResponse> {
      return client.post<AuthOnboardingResponse, AuthOnboardingRequest>(
        '/auth/onboarding',
        payload,
        {
          signal,
          includeOrganizationHeader: false,
        },
        MODULE_NAME,
      )
    },

    getOrganizationContext(
      organizationId: string,
      signal?: AbortSignal,
    ): Promise<AuthContextResponse> {
      return client.get<AuthContextResponse>(
        '/auth/context',
        {
          signal,
          includeOrganizationHeader: false,
          headers: {
            'X-Organization-ID': organizationId,
          },
        },
        MODULE_NAME,
      )
    },

    updateProfile(
      payload: AuthProfileUpdateRequest,
      signal?: AbortSignal,
    ): Promise<AuthProfileUpdateResponse> {
      return client.patch<
        AuthProfileUpdateResponse,
        AuthProfileUpdateRequest
      >(
        '/auth/profile',
        payload,
        {
          signal,
          includeOrganizationHeader: false,
        },
        MODULE_NAME,
      )
    },
  }
}

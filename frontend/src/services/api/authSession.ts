import type { AuthTokenResponse } from '../../types/authApi'

interface InMemoryAuthSessionState {
  accessToken: string | null
  refreshToken: string | null
  tokenType: string
  expiresAtMs: number | null
  activeOrganizationId: string | null
  generation: number
}

const EXPIRY_SKEW_MS = 30_000

const sessionState: InMemoryAuthSessionState = {
  accessToken: null,
  refreshToken: null,
  tokenType: 'bearer',
  expiresAtMs: null,
  activeOrganizationId: null,
  generation: 0,
}

let activeRefreshPromise: Promise<AuthTokenResponse> | null = null
const sessionClearedListeners = new Set<() => void>()
const organizationChangedListeners = new Set<(organizationId: string | null) => void>()

/**
 * Temporary strictly in-memory session storage for Stage 1 integration.
 * Tokens are intentionally never written to localStorage, sessionStorage, cookies,
 * or console output.
 */
export const authSession = {
  setTokens(response: AuthTokenResponse): void {
    const expiresInSeconds =
      typeof response.expires_in === 'number' &&
      Number.isFinite(response.expires_in) &&
      response.expires_in > 0
        ? response.expires_in
        : 0

    sessionState.accessToken = response.access_token
    sessionState.refreshToken = response.refresh_token
    sessionState.tokenType = response.token_type || 'bearer'
    sessionState.expiresAtMs =
      expiresInSeconds > 0 ? Date.now() + expiresInSeconds * 1000 : null
  },

  getAccessToken(): string | null {
    return sessionState.accessToken
  },

  getRefreshToken(): string | null {
    return sessionState.refreshToken
  },

  getTokenType(): string {
    return sessionState.tokenType
  },

  getExpiresAtMs(): number | null {
    return sessionState.expiresAtMs
  },

  getGeneration(): number {
    return sessionState.generation
  },

  hasTokens(): boolean {
    return Boolean(sessionState.accessToken && sessionState.refreshToken)
  },

  isAccessTokenExpiringSoon(nowMs = Date.now()): boolean {
    if (!sessionState.accessToken) return false
    if (sessionState.expiresAtMs === null) return false
    return nowMs + EXPIRY_SKEW_MS >= sessionState.expiresAtMs
  },

  setActiveOrganizationId(organizationId: string | null): void {
    const normalized = organizationId?.trim() || null
    const changed = sessionState.activeOrganizationId !== normalized
    sessionState.activeOrganizationId = normalized
    if (changed) {
      for (const listener of organizationChangedListeners) {
        listener(normalized)
      }
    }
  },

  getActiveOrganizationId(): string | null {
    return sessionState.activeOrganizationId
  },

  /**
   * Executes at most one concurrent token refresh and discards stale responses
   * if clearSession() was invoked while the refresh request was in flight.
   */
  async runSingleFlightRefresh(
    refreshFn: (refreshToken: string) => Promise<AuthTokenResponse>,
  ): Promise<AuthTokenResponse> {
    if (activeRefreshPromise) {
      return activeRefreshPromise
    }

    const currentRefreshToken = sessionState.refreshToken
    if (!currentRefreshToken) {
      throw new Error('No refresh token available for session renewal.')
    }

    const generationAtStart = sessionState.generation

    const executeRefresh = async (): Promise<AuthTokenResponse> => {
      try {
        const refreshed = await refreshFn(currentRefreshToken)
        if (sessionState.generation !== generationAtStart) {
          throw new Error('Session was cleared while token refresh was in flight.')
        }
        authSession.setTokens(refreshed)
        return refreshed
      } catch (error) {
        if (sessionState.generation === generationAtStart) {
          authSession.clearSession()
        }
        throw error
      }
    }

    const promise = executeRefresh().finally(() => {
      if (activeRefreshPromise === promise) {
        activeRefreshPromise = null
      }
    })

    activeRefreshPromise = promise
    return promise
  },

  clearSession(): void {
    sessionState.generation += 1
    sessionState.accessToken = null
    sessionState.refreshToken = null
    sessionState.tokenType = 'bearer'
    sessionState.expiresAtMs = null
    sessionState.activeOrganizationId = null
    activeRefreshPromise = null

    for (const listener of organizationChangedListeners) {
      listener(null)
    }
    for (const listener of sessionClearedListeners) {
      listener()
    }
  },

  subscribeSessionCleared(listener: () => void): () => void {
    sessionClearedListeners.add(listener)
    return () => {
      sessionClearedListeners.delete(listener)
    }
  },

  subscribeOrganizationChanged(
    listener: (organizationId: string | null) => void,
  ): () => void {
    organizationChangedListeners.add(listener)
    return () => {
      organizationChangedListeners.delete(listener)
    }
  },
}

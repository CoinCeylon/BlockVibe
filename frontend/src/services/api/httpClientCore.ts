import axios, {
  type AxiosAdapter,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios'
import { normalizeEndpointPathWithBase } from '../../config/moduleContracts'
import type { ApiRequestOptions } from '../../types/api'
import { AppApiError, normalizeAxiosError } from './apiErrors'
import { authSession } from './authSession'

export type AuthHeaderProvider = () => Record<string, string> | null
export type UnauthorizedHandler = () => void
export type TokenRefreshHandler = () => Promise<boolean>

export interface HttpClientRuntimeConfig {
  getBaseUrl: () => string
  defaultTimeoutMs: number
  adapter?: AxiosAdapter
}

interface ExtendedRequestConfig extends InternalAxiosRequestConfig {
  __skipAuthHeaders?: boolean
  __skipAuthRefresh?: boolean
  __includeOrganizationHeader?: boolean
  __retriedAfterRefresh?: boolean
}

function isAuthLifecyclePath(url: string | undefined): boolean {
  if (!url) return false
  return (
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh') ||
    url.includes('/auth/logout')
  )
}

function getDefaultAuthHeaders(includeOrganizationHeader: boolean): Record<string, string> {
  const headers: Record<string, string> = {}
  const accessToken = authSession.getAccessToken()
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }
  if (includeOrganizationHeader) {
    const orgId = authSession.getActiveOrganizationId()
    if (orgId) {
      headers['X-Organization-ID'] = orgId
    }
  }
  return headers
}

export function createApiClient(runtime: HttpClientRuntimeConfig) {
  let authHeaderProvider: AuthHeaderProvider | null = null
  let unauthorizedHandler: UnauthorizedHandler | null = null
  let tokenRefreshHandler: TokenRefreshHandler | null = null

  const axiosInstance: AxiosInstance = axios.create({
    timeout: runtime.defaultTimeoutMs,
    withCredentials: false,
    adapter: runtime.adapter,
    headers: {
      Accept: 'application/json',
    },
  })

  axiosInstance.interceptors.request.use((config) => {
    const ext = config as ExtendedRequestConfig
    const baseUrl = runtime.getBaseUrl().replace(/\/+$/, '')
    if (baseUrl) {
      config.baseURL = baseUrl
    }
    if (config.url) {
      config.url = normalizeEndpointPathWithBase(config.url, baseUrl)
    }

    if (!ext.__skipAuthHeaders) {
      const includeOrg = ext.__includeOrganizationHeader ?? false
      const defaults = getDefaultAuthHeaders(includeOrg)
      for (const [key, value] of Object.entries(defaults)) {
        if (!config.headers.has(key)) {
          config.headers.set(key, value)
        }
      }

      const extraHeaders = authHeaderProvider?.()
      if (extraHeaders) {
        for (const [key, value] of Object.entries(extraHeaders)) {
          if (!config.headers.has(key)) {
            config.headers.set(key, value)
          }
        }
      }
    }

    return config
  })

  axiosInstance.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!axios.isAxiosError(error) || !error.config) {
        return Promise.reject(normalizeAxiosError(error))
      }

      const originalConfig = error.config as ExtendedRequestConfig
      const status = error.response?.status ?? null
      const method = (originalConfig.method ?? 'get').toLowerCase()
      const isSafeRead = method === 'get' || method === 'head'
      const generationAtFailure = authSession.getGeneration()

      // 403 Forbidden is NEVER treated as an expired token condition.
      if (status === 403) {
        return Promise.reject(normalizeAxiosError(error))
      }

      const canAttemptRefresh =
        status === 401 &&
        !originalConfig.__skipAuthRefresh &&
        !originalConfig.__skipAuthHeaders &&
        !originalConfig.__retriedAfterRefresh &&
        !isAuthLifecyclePath(originalConfig.url) &&
        Boolean(tokenRefreshHandler) &&
        Boolean(authSession.getRefreshToken())

      // Only retry safe idempotent GET requests after single-flight refresh.
      if (canAttemptRefresh && isSafeRead && tokenRefreshHandler) {
        originalConfig.__retriedAfterRefresh = true
        try {
          const refreshed = await tokenRefreshHandler()
          if (
            refreshed &&
            authSession.getGeneration() === generationAtFailure &&
            authSession.getAccessToken()
          ) {
            originalConfig.headers.set(
              'Authorization',
              `Bearer ${authSession.getAccessToken()}`,
            )
            return axiosInstance.request(originalConfig)
          }
        } catch {
          // Refresh failure clears session and invokes unauthorizedHandler below
        }
      }

      const normalized = normalizeAxiosError(error)
      if (
        normalized.details.code === 'UNAUTHORIZED' &&
        !originalConfig.__skipAuthRefresh &&
        !isAuthLifecyclePath(originalConfig.url)
      ) {
        authSession.clearSession()
        unauthorizedHandler?.()
      }
      return Promise.reject(normalized)
    },
  )

  function buildAxiosConfig(options?: ApiRequestOptions): AxiosRequestConfig {
    const cfg: AxiosRequestConfig & {
      __skipAuthHeaders?: boolean
      __skipAuthRefresh?: boolean
      __includeOrganizationHeader?: boolean
    } = {
      signal: options?.signal,
      timeout: options?.timeoutMs ?? runtime.defaultTimeoutMs,
      params: options?.params,
      headers: options?.headers,
      __skipAuthHeaders: options?.skipAuthHeaders,
      __skipAuthRefresh: options?.skipAuthRefresh,
      __includeOrganizationHeader: options?.includeOrganizationHeader,
      onUploadProgress: options?.onUploadProgress
        ? (evt) => {
            if (!evt.total) return
            const percent = Math.min(
              100,
              Math.round((evt.loaded / evt.total) * 100),
            )
            options.onUploadProgress?.(percent)
          }
        : undefined,
    }
    return cfg
  }

  function assertBaseUrlConfigured(url: string, moduleName: string): void {
    if (!runtime.getBaseUrl() && !/^https?:\/\//i.test(url)) {
      throw new AppApiError({
        code: 'ENDPOINT_NOT_CONFIGURED',
        message: 'VITE_API_BASE_URL is not configured for Integration Mode.',
        statusCode: null,
        moduleName,
        retryable: false,
      })
    }
  }

  async function ensureFreshTokenBeforeRequest(options?: ApiRequestOptions): Promise<void> {
    if (options?.skipAuthHeaders || options?.skipAuthRefresh) return
    if (
      tokenRefreshHandler &&
      authSession.hasTokens() &&
      authSession.isAccessTokenExpiringSoon()
    ) {
      const generationAtStart = authSession.getGeneration()
      const ok = await tokenRefreshHandler()
      if (!ok || authSession.getGeneration() !== generationAtStart) {
        unauthorizedHandler?.()
        throw new AppApiError({
          code: 'UNAUTHORIZED',
          message: 'Your session has expired. Please sign in again.',
          statusCode: 401,
          moduleName: 'Backend Auth',
          retryable: false,
        })
      }
    }
  }

  return {
    axiosInstance,
    registerAuthHeaderProvider(provider: AuthHeaderProvider | null): void {
      authHeaderProvider = provider
    },
    registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
      unauthorizedHandler = handler
    },
    registerTokenRefreshHandler(handler: TokenRefreshHandler | null): void {
      tokenRefreshHandler = handler
    },
    setAdapter(adapter: AxiosAdapter | undefined): void {
      axiosInstance.defaults.adapter = adapter
    },

    async get<T>(
      url: string,
      options?: ApiRequestOptions,
      moduleName = 'Backend API',
    ): Promise<T> {
      assertBaseUrlConfigured(url, moduleName)
      await ensureFreshTokenBeforeRequest(options)

      try {
        const res = await axiosInstance.get<T>(url, buildAxiosConfig(options))
        return res.data
      } catch (firstErr) {
        const normalized = normalizeAxiosError(firstErr, moduleName)
        if (options?.allowIdempotentRetry && normalized.details.retryable) {
          try {
            const retryRes = await axiosInstance.get<T>(
              url,
              buildAxiosConfig(options),
            )
            return retryRes.data
          } catch (retryErr) {
            throw normalizeAxiosError(retryErr, moduleName)
          }
        }
        throw normalized
      }
    },

    /**
     * Mutations NEVER auto-retry to avoid duplicate submissions.
     */
    async post<TResponse, TBody = unknown>(
      url: string,
      body?: TBody,
      options?: ApiRequestOptions,
      moduleName = 'Backend API',
    ): Promise<TResponse> {
      assertBaseUrlConfigured(url, moduleName)
      await ensureFreshTokenBeforeRequest(options)

      try {
        const res = await axiosInstance.post<TResponse>(
          url,
          body,
          buildAxiosConfig(options),
        )
        return res.data
      } catch (err) {
        throw normalizeAxiosError(err, moduleName)
      }
    },

    async put<TResponse, TBody = unknown>(
      url: string,
      body?: TBody,
      options?: ApiRequestOptions,
      moduleName = 'Backend API',
    ): Promise<TResponse> {
      assertBaseUrlConfigured(url, moduleName)
      await ensureFreshTokenBeforeRequest(options)

      try {
        const res = await axiosInstance.put<TResponse>(
          url,
          body,
          buildAxiosConfig(options),
        )
        return res.data
      } catch (err) {
        throw normalizeAxiosError(err, moduleName)
      }
    },

    async patch<TResponse, TBody = unknown>(
      url: string,
      body?: TBody,
      options?: ApiRequestOptions,
      moduleName = 'Backend API',
    ): Promise<TResponse> {
      assertBaseUrlConfigured(url, moduleName)
      await ensureFreshTokenBeforeRequest(options)

      try {
        const res = await axiosInstance.patch<TResponse>(
          url,
          body,
          buildAxiosConfig(options),
        )
        return res.data
      } catch (err) {
        throw normalizeAxiosError(err, moduleName)
      }
    },

    async delete<TResponse = void>(
      url: string,
      options?: ApiRequestOptions,
      moduleName = 'Backend API',
    ): Promise<TResponse> {
      assertBaseUrlConfigured(url, moduleName)
      await ensureFreshTokenBeforeRequest(options)

      try {
        const res = await axiosInstance.delete<TResponse>(
          url,
          buildAxiosConfig(options),
        )
        return res.data
      } catch (err) {
        throw normalizeAxiosError(err, moduleName)
      }
    },
  }
}

export type HttpClientInstance = ReturnType<typeof createApiClient>

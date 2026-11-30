import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios'
import { getApiBaseUrl } from '../../config/apiConfig'
import { ENV_CONFIG } from '../../config/env'
import type { ApiRequestOptions } from '../../types/api'
import { AppApiError, normalizeAxiosError } from './apiErrors'

type AuthHeaderProvider = () => Record<string, string> | null
type UnauthorizedHandler = () => void

let authHeaderProvider: AuthHeaderProvider | null = null
let unauthorizedHandler: UnauthorizedHandler | null = null

/**
 * Registers how Integration Mode injects session credentials (e.g. Bearer header or custom CSRF header)
 * without assuming JWT before the backend contract confirms it.
 */
export function registerAuthHeaderProvider(provider: AuthHeaderProvider | null): void {
  authHeaderProvider = provider
}

export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

const axiosInstance: AxiosInstance = axios.create({
  timeout: ENV_CONFIG.requestTimeoutMs,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
  },
})

axiosInstance.interceptors.request.use((config) => {
  const baseUrl = getApiBaseUrl()
  if (baseUrl) {
    config.baseURL = baseUrl
  }
  const extraHeaders = authHeaderProvider?.()
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      config.headers.set(key, value)
    }
  }
  return config
})

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    const normalized = normalizeAxiosError(error)
    if (normalized.details.code === 'UNAUTHORIZED') {
      unauthorizedHandler?.()
    }
    return Promise.reject(normalized)
  },
)

function buildAxiosConfig(options?: ApiRequestOptions): AxiosRequestConfig {
  return {
    signal: options?.signal,
    timeout: options?.timeoutMs ?? ENV_CONFIG.requestTimeoutMs,
    params: options?.params,
    headers: options?.headers,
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
}

export const apiClient = {
  async get<T>(
    url: string,
    options?: ApiRequestOptions,
    moduleName = 'Backend API',
  ): Promise<T> {
    if (!getApiBaseUrl() && !/^https?:\/\//i.test(url)) {
      throw new AppApiError({
        code: 'ENDPOINT_NOT_CONFIGURED',
        message: 'VITE_API_BASE_URL is not configured for Integration Mode.',
        statusCode: null,
        moduleName,
        retryable: false,
      })
    }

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
   * Mutations NEVER auto-retry to avoid duplicate tender awards, quotations, or transactions.
   */
  async post<TResponse, TBody = unknown>(
    url: string,
    body?: TBody,
    options?: ApiRequestOptions,
    moduleName = 'Backend API',
  ): Promise<TResponse> {
    if (!getApiBaseUrl() && !/^https?:\/\//i.test(url)) {
      throw new AppApiError({
        code: 'ENDPOINT_NOT_CONFIGURED',
        message: 'VITE_API_BASE_URL is not configured for Integration Mode.',
        statusCode: null,
        moduleName,
        retryable: false,
      })
    }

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

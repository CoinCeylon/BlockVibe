export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'ENDPOINT_NOT_CONFIGURED'
  | 'SERVER_ERROR'
  | 'UNKNOWN'

export type ApiFieldErrors = Record<string, string>

export interface ApiErrorDetails {
  code: ApiErrorCode
  message: string
  statusCode: number | null
  moduleName?: string
  fieldErrors?: ApiFieldErrors
  retryable: boolean
}

export interface PaginatedApiResponse<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
  hasNextPage: boolean
}

export interface ApiRequestOptions {
  signal?: AbortSignal
  timeoutMs?: number
  params?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
  /** Set true ONLY for explicitly safe, idempotent GET operations when desired. */
  allowIdempotentRetry?: boolean
  /** Skip Authorization header injection (e.g. login/register/refresh). */
  skipAuthHeaders?: boolean
  /** Skip 401 refresh & unauthorized redirect handling (e.g. login/register/refresh/status probe). */
  skipAuthRefresh?: boolean
  /** Attach X-Organization-ID when an active organization is selected. */
  includeOrganizationHeader?: boolean
  onUploadProgress?: (percent: number) => void
}

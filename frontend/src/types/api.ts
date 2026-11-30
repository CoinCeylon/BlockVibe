export type ApiErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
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
  onUploadProgress?: (percent: number) => void
}

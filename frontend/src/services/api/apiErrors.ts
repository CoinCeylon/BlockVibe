import axios from 'axios'
import { MODULE_CONTRACTS } from '../../config/moduleContracts'
import type {
  ApiErrorCode,
  ApiErrorDetails,
  ApiFieldErrors,
} from '../../types/api'
import type { IntegrationModuleKey } from '../../types/integration'

export class AppApiError extends Error {
  readonly details: ApiErrorDetails

  constructor(details: ApiErrorDetails) {
    super(details.message)
    this.name = 'AppApiError'
    this.details = details
  }
}

export function isAppApiError(error: unknown): error is AppApiError {
  return error instanceof AppApiError
}

export function createModuleNotConfiguredError(
  key: IntegrationModuleKey,
  customMessage?: string,
): AppApiError {
  const contract = MODULE_CONTRACTS[key]
  return new AppApiError({
    code: 'ENDPOINT_NOT_CONFIGURED',
    message:
      customMessage ??
      `${contract.label} is not available yet in Integration Mode. ${contract.missingContractNote}`,
    statusCode: null,
    moduleName: contract.label,
    retryable: false,
  })
}

export function createServiceUnavailableError(
  moduleName: string,
  message?: string,
): AppApiError {
  return new AppApiError({
    code: 'SERVICE_UNAVAILABLE',
    message:
      message ??
      `${moduleName} is currently unreachable or unavailable. Switch to Demo Mode or retry when the service is online.`,
    statusCode: 503,
    moduleName,
    retryable: true,
  })
}

function extractFieldErrors(data: unknown): ApiFieldErrors | undefined {
  if (!data || typeof data !== 'object') return undefined
  const record = data as Record<string, unknown>

  // Supports FastAPI detail arrays or flat { errors: { field: msg } } shapes
  if (record.errors && typeof record.errors === 'object') {
    const out: ApiFieldErrors = {}
    for (const [k, v] of Object.entries(
      record.errors as Record<string, unknown>,
    )) {
      if (typeof v === 'string') out[k] = v
      else if (Array.isArray(v) && typeof v[0] === 'string') out[k] = v[0]
    }
    return Object.keys(out).length > 0 ? out : undefined
  }

  if (Array.isArray(record.detail)) {
    const out: ApiFieldErrors = {}
    for (const item of record.detail) {
      if (item && typeof item === 'object') {
        const loc = (item as { loc?: unknown[]; msg?: unknown }).loc
        const msg = (item as { msg?: unknown }).msg
        const field =
          Array.isArray(loc) && loc.length > 0
            ? String(loc[loc.length - 1])
            : 'field'
        if (typeof msg === 'string') out[field] = msg
      }
    }
    return Object.keys(out).length > 0 ? out : undefined
  }

  return undefined
}

function extractServerMessage(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const record = data as Record<string, unknown>
  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message.trim()
  }
  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail.trim()
  }
  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const messages = record.detail
      .map((item) => {
        if (!item || typeof item !== 'object') return null
        const msg = (item as { msg?: unknown }).msg
        return typeof msg === 'string' && msg.trim() ? msg.trim() : null
      })
      .filter((msg): msg is string => Boolean(msg))
    if (messages.length > 0) {
      return messages.join(' ')
    }
  }
  return null
}

export function normalizeAxiosError(
  error: unknown,
  moduleName = 'Backend API',
): AppApiError {
  if (isAppApiError(error)) {
    return error
  }

  if (axios.isCancel(error)) {
    return new AppApiError({
      code: 'CANCELLED',
      message: 'Request was cancelled.',
      statusCode: null,
      moduleName,
      retryable: false,
    })
  }

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message)) {
      return new AppApiError({
        code: 'TIMEOUT',
        message: `${moduleName} request timed out. Verify the server is running and reachable.`,
        statusCode: null,
        moduleName,
        retryable: true,
      })
    }

    if (!error.response) {
      return new AppApiError({
        code: 'NETWORK_ERROR',
        message: `Unable to reach ${moduleName}. Check network connectivity and VITE_API_BASE_URL configuration.`,
        statusCode: null,
        moduleName,
        retryable: true,
      })
    }

    const status = error.response.status
    const serverMsg = extractServerMessage(error.response.data)
    const fieldErrors = extractFieldErrors(error.response.data)

    let code: ApiErrorCode = 'UNKNOWN'
    let retryable = false

    if (status === 401) {
      code = 'UNAUTHORIZED'
    } else if (status === 403) {
      code = 'FORBIDDEN'
    } else if (status === 404) {
      code = 'NOT_FOUND'
    } else if (status === 409) {
      code = 'CONFLICT'
    } else if (status === 429) {
      code = 'RATE_LIMITED'
      retryable = true
    } else if (status === 400 || status === 422) {
      code = 'VALIDATION_ERROR'
    } else if (status === 502 || status === 503 || status === 504) {
      code = 'SERVICE_UNAVAILABLE'
      retryable = true
    } else if (status >= 500) {
      code = 'SERVER_ERROR'
      retryable = true
    }

    const defaultMessage =
      status === 401
        ? 'Your session has expired or you are not authorized. Please sign in again.'
        : status === 403
          ? 'You do not have permission to access or modify this resource.'
          : status === 409
        ? 'This action conflicts with the current account or resource state.'
        : status === 413
          ? 'Upload size exceeds the 20 MiB maximum PDF limit.'
          : status === 415
            ? 'Only application/pdf files are supported.'
            : status === 429
              ? 'Too many requests. Please wait a moment before trying again.'
              : status === 503
                ? `${moduleName} is temporarily unavailable.`
                : `${moduleName} returned HTTP status ${status}.`

    return new AppApiError({
      code,
      message: serverMsg ?? defaultMessage,
      statusCode: status,
      moduleName,
      fieldErrors,
      retryable,
    })
  }

  return new AppApiError({
    code: 'UNKNOWN',
    message:
      error instanceof Error
        ? error.message
        : `Unexpected error communicating with ${moduleName}.`,
    statusCode: null,
    moduleName,
    retryable: false,
  })
}

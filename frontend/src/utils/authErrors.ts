import type { FieldErrors } from '../types/auth'
import { isAppApiError } from '../services/api/apiErrors'

export function extractAuthErrorMessage(
  error: unknown,
  fallback = 'Authentication request failed. Please try again.',
): string {
  if (isAppApiError(error)) {
    const { statusCode, message } = error.details

    if (statusCode === 429) {
      return (
        message ||
        'Too many authentication attempts. Please wait a moment and try again.'
      )
    }
    if (statusCode === 409) {
      return (
        message ||
        'Onboarding has already been completed for this account.'
      )
    }
    if (statusCode === 403) {
      return (
        message ||
        'You do not have permission for this organization or action.'
      )
    }
    if (statusCode === 401) {
      return (
        message ||
        'Invalid credentials or expired session. Please sign in again.'
      )
    }
    if (statusCode === 400 || statusCode === 422) {
      if (error.details.fieldErrors) {
        const firstFieldMsg = Object.values(error.details.fieldErrors)[0]
        if (firstFieldMsg) {
          return firstFieldMsg
        }
      }
      return message || 'Please verify the entered fields and try again.'
    }
    if (statusCode === 503) {
      return (
        message ||
        'Authentication service is temporarily unavailable. Try again shortly.'
      )
    }

    return message || fallback
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message
  }

  return fallback
}

export function extractAuthFieldErrors<TField extends string>(
  error: unknown,
  fieldMap: Record<string, TField>,
): FieldErrors<TField> {
  if (!isAppApiError(error) || !error.details.fieldErrors) {
    return {}
  }

  const mapped: FieldErrors<TField> = {}
  for (const [apiField, msg] of Object.entries(error.details.fieldErrors)) {
    const targetField = fieldMap[apiField]
    if (targetField && msg) {
      mapped[targetField] = msg
    }
  }
  return mapped
}

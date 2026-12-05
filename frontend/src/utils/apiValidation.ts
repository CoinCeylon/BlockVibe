import type { ApiFieldErrors } from '../types/api'
import { isAppApiError } from '../services/api/apiErrors'

export function extractApiFieldErrorMessage(
  error: unknown,
  fieldName: string,
): string | undefined {
  if (!isAppApiError(error)) return undefined
  return error.details.fieldErrors?.[fieldName]
}

export function mergeServerFieldErrors(
  localErrors: Record<string, string>,
  serverError: unknown,
): Record<string, string> {
  if (!isAppApiError(serverError) || !serverError.details.fieldErrors) {
    return localErrors
  }
  const serverFields: ApiFieldErrors = serverError.details.fieldErrors
  return {
    ...localErrors,
    ...serverFields,
  }
}

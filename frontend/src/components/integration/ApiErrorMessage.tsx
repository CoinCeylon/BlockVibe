import { AlertCircle, RotateCcw } from 'lucide-react'
import { isAppApiError } from '../../services/api/apiErrors'
import { Button } from '../ui/Button'

interface ApiErrorMessageProps {
  error: unknown
  onRetry?: () => void
}

export function ApiErrorMessage({ error, onRetry }: ApiErrorMessageProps) {
  if (!error) return null

  const normalized = isAppApiError(error) ? error.details : null
  const message = normalized
    ? normalized.message
    : error instanceof Error
      ? error.message
      : 'An unexpected error occurred.'

  return (
    <div
      role="alert"
      className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">
            {normalized?.moduleName
              ? `${normalized.moduleName} Error (${normalized.code})`
              : 'Request Error'}
          </p>
          <p className="mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (normalized?.retryable ?? true) ? (
        <Button
          variant="outline"
          size="sm"
          leftIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
          onClick={onRetry}
        >
          Retry
        </Button>
      ) : null}
    </div>
  )
}

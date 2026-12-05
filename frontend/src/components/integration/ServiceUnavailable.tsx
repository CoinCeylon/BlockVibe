import { AlertTriangle, RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface ServiceUnavailableProps {
  serviceName: string
  message: string
  onRetry?: () => void
}

export function ServiceUnavailable({
  serviceName,
  message,
  onRetry,
}: ServiceUnavailableProps) {
  return (
    <Card padding="md" className="border-amber-200 bg-amber-50/70">
      <div className="flex items-start gap-3 text-xs text-amber-900">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
          aria-hidden="true"
        />
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            {serviceName} Unavailable
          </h3>
          <p className="mt-1">{message}</p>
          {onRetry ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onRetry}
            >
              Retry Connection
            </Button>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

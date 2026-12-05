import { Badge } from '../../ui'

export interface ConfidenceIndicatorProps {
  confidenceScore?: number
}

export function ConfidenceIndicator({
  confidenceScore,
}: ConfidenceIndicatorProps) {
  if (typeof confidenceScore !== 'number' || Number.isNaN(confidenceScore)) {
    return null
  }

  const pct = Math.round(confidenceScore * 100)
  const variant = pct >= 90 ? 'emerald' : pct >= 75 ? 'blue' : 'amber'

  return (
    <Badge variant={variant} size="sm">
      Demo Confidence: {pct}%
    </Badge>
  )
}

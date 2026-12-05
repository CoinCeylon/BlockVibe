import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { Badge } from '../ui/Badge'

interface IntegrationModeBadgeProps {
  className?: string
}

export function IntegrationModeBadge({ className }: IntegrationModeBadgeProps) {
  const { isIntegrationMode } = useIntegrationMode()

  return (
    <Badge
      variant={isIntegrationMode ? 'blue' : 'amber'}
      size="sm"
      dot
      className={className}
    >
      {isIntegrationMode ? 'Integration Mode' : 'Demo Mode'}
    </Badge>
  )
}

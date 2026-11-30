import type { TenderStatus } from '../../../types/procurement'
import { Badge } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface TenderStatusBadgeProps {
  status: TenderStatus
  className?: string
}

const TENDER_STATUS_BADGE_MAP: Record<TenderStatus, BadgeVariant> = {
  Draft: 'neutral',
  Open: 'emerald',
  Closed: 'amber',
  'Under Evaluation': 'blue',
  Awarded: 'navy',
  Completed: 'emerald',
  Cancelled: 'red',
}

export function TenderStatusBadge({
  status,
  className,
}: TenderStatusBadgeProps) {
  return (
    <Badge
      variant={TENDER_STATUS_BADGE_MAP[status]}
      size="sm"
      dot
      className={className}
    >
      {status}
    </Badge>
  )
}

import { Clock } from 'lucide-react'
import { getDeadlineRemainingInfo } from '../../../utils/quotationCalculations'
import { Badge } from '../../ui'

export interface TenderDeadlineBadgeProps {
  deadlineIso: string
  className?: string
}

export function TenderDeadlineBadge({
  deadlineIso,
  className,
}: TenderDeadlineBadgeProps) {
  const info = getDeadlineRemainingInfo(deadlineIso)

  if (info.isExpired) {
    return (
      <Badge
        variant="red"
        size="sm"
        icon={<Clock className="h-3 w-3" aria-hidden="true" />}
        className={className}
      >
        Closed / Expired
      </Badge>
    )
  }

  if (info.isClosingSoon) {
    return (
      <Badge
        variant="amber"
        size="sm"
        icon={<Clock className="h-3 w-3" aria-hidden="true" />}
        className={className}
      >
        Closing Soon · {info.label}
      </Badge>
    )
  }

  return (
    <Badge
      variant="emerald"
      size="sm"
      icon={<Clock className="h-3 w-3" aria-hidden="true" />}
      className={className}
    >
      Open · {info.label}
    </Badge>
  )
}

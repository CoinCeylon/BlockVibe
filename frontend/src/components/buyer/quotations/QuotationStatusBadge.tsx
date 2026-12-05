import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  FileEdit,
  Lock,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react'
import type { QuotationSubmissionStatus } from '../../../types/quotation'
import { Badge } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface QuotationStatusBadgeProps {
  status: QuotationSubmissionStatus
  className?: string
}

const QUOTATION_STATUS_MAP: Record<
  QuotationSubmissionStatus,
  { variant: BadgeVariant; icon: typeof Lock }
> = {
  Draft: { variant: 'neutral', icon: FileEdit },
  Accepted: { variant: 'emerald', icon: CheckCircle2 },
  Cancelled: { variant: 'red', icon: XCircle },
  Submitted: { variant: 'blue', icon: CheckCircle2 },
  Sealed: { variant: 'navy', icon: Lock },
  'Under Review': { variant: 'blue', icon: Sparkles },
  'Awaiting Review': { variant: 'emerald', icon: Clock },
  'Verification Pending': { variant: 'amber', icon: ShieldAlert },
  Qualified: { variant: 'emerald', icon: CheckCircle2 },
  Disqualified: { variant: 'red', icon: AlertTriangle },
  Awarded: { variant: 'emerald', icon: Award },
  'Not Selected': { variant: 'neutral', icon: XCircle },
  Withdrawn: { variant: 'red', icon: XCircle },
}

export function QuotationStatusBadge({
  status,
  className,
}: QuotationStatusBadgeProps) {
  const config = QUOTATION_STATUS_MAP[status]
  const Icon = config.icon

  return (
    <Badge
      variant={config.variant}
      size="sm"
      icon={<Icon className="h-3 w-3" aria-hidden="true" />}
      className={className}
    >
      {status}
    </Badge>
  )
}

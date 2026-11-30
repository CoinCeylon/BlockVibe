import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  Loader2,
  ShieldQuestion,
  WifiOff,
  XCircle,
} from 'lucide-react'
import type { VerificationStatus } from '../../types/verification'
import { Badge } from '../ui'
import type { BadgeVariant } from '../ui'

export interface VerificationStatusBadgeProps {
  status: VerificationStatus
  className?: string
}

const STATUS_MAP: Record<
  VerificationStatus,
  { variant: BadgeVariant; icon: typeof Clock; spin?: boolean }
> = {
  'Not Requested': { variant: 'neutral', icon: ShieldQuestion },
  'Credential Required': { variant: 'amber', icon: FileWarning },
  Pending: { variant: 'amber', icon: Clock },
  Processing: { variant: 'blue', icon: Loader2, spin: true },
  Verified: { variant: 'emerald', icon: CheckCircle2 },
  Failed: { variant: 'red', icon: XCircle },
  Expired: { variant: 'red', icon: AlertTriangle },
  'Service Unavailable': { variant: 'red', icon: WifiOff },
}

export function VerificationStatusBadge({
  status,
  className,
}: VerificationStatusBadgeProps) {
  const cfg = STATUS_MAP[status]
  const Icon = cfg.icon

  return (
    <Badge
      variant={cfg.variant}
      size="sm"
      icon={
        <Icon
          className={`h-3 w-3 ${cfg.spin ? 'animate-spin' : ''}`}
          aria-hidden="true"
        />
      }
      className={className}
    >
      {status}
    </Badge>
  )
}

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react'
import type { EscrowStatus } from '../../types/escrow'
import { Badge } from '../ui/Badge'

interface EscrowStatusBadgeProps {
  status: EscrowStatus
}

export function EscrowStatusBadge({ status }: EscrowStatusBadgeProps) {
  switch (status) {
    case 'Awaiting Funding':
      return (
        <Badge
          variant="amber"
          icon={<Clock className="h-3 w-3" aria-hidden="true" />}
        >
          Awaiting Funding
        </Badge>
      )
    case 'Funding Pending':
    case 'Release Pending':
    case 'Refund Pending':
      return (
        <Badge
          variant="blue"
          icon={<Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Funded':
    case 'Awaiting Delivery':
      return (
        <Badge
          variant="blue"
          icon={<ShieldCheck className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Delivery Confirmed':
      return (
        <Badge
          variant="emerald"
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          Delivery Confirmed
        </Badge>
      )
    case 'Released':
      return (
        <Badge
          variant="emerald"
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          Released
        </Badge>
      )
    case 'Refunded':
      return (
        <Badge
          variant="neutral"
          icon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
        >
          Refunded
        </Badge>
      )
    case 'Disputed':
      return (
        <Badge
          variant="red"
          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
        >
          Disputed
        </Badge>
      )
    case 'Failed':
    default:
      return (
        <Badge
          variant="red"
          icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
        >
          Failed
        </Badge>
      )
  }
}

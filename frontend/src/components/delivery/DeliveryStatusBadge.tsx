import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileEdit,
  Package,
  SearchCheck,
  XCircle,
} from 'lucide-react'
import type { DeliveryStatus } from '../../types/delivery'
import { Badge } from '../ui/Badge'

interface DeliveryStatusBadgeProps {
  status: DeliveryStatus
}

export function DeliveryStatusBadge({ status }: DeliveryStatusBadgeProps) {
  switch (status) {
    case 'Awaiting Preparation':
    case 'Preparing':
      return (
        <Badge
          variant="neutral"
          icon={<Package className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Draft':
      return (
        <Badge
          variant="neutral"
          icon={<FileEdit className="h-3 w-3" aria-hidden="true" />}
        >
          Draft
        </Badge>
      )
    case 'Submitted':
    case 'Awaiting Inspection':
      return (
        <Badge
          variant="amber"
          icon={<Clock className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Under Inspection':
      return (
        <Badge
          variant="blue"
          icon={<SearchCheck className="h-3 w-3" aria-hidden="true" />}
        >
          Under Inspection
        </Badge>
      )
    case 'Correction Required':
      return (
        <Badge
          variant="amber"
          icon={<ClipboardList className="h-3 w-3" aria-hidden="true" />}
        >
          Correction Required
        </Badge>
      )
    case 'Rejected':
      return (
        <Badge
          variant="red"
          icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
        >
          Rejected
        </Badge>
      )
    case 'Accepted':
    case 'Completed':
      return (
        <Badge
          variant="emerald"
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Disputed':
    default:
      return (
        <Badge
          variant="red"
          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
  }
}

import { AlertTriangle, CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react'
import type { TransactionFlowStatus } from '../../types/transaction'
import { Badge } from '../ui/Badge'

interface TransactionStatusBadgeProps {
  status: TransactionFlowStatus
}

export function TransactionStatusBadge({ status }: TransactionStatusBadgeProps) {
  switch (status) {
    case 'Confirmed':
      return (
        <Badge
          variant="emerald"
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          Confirmed
        </Badge>
      )
    case 'Awaiting Wallet Approval':
    case 'Submitted':
      return (
        <Badge
          variant="blue"
          icon={<Clock className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Submitting':
    case 'Confirming':
      return (
        <Badge
          variant="amber"
          icon={<Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'User Rejected':
    case 'Confirmation Timeout':
      return (
        <Badge
          variant="amber"
          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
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

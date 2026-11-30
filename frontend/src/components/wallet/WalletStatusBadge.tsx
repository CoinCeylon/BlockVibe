import { AlertTriangle, CheckCircle2, Loader2, ShieldOff, Wallet } from 'lucide-react'
import type { WalletConnectionStatus } from '../../types/wallet'
import { Badge } from '../ui/Badge'

interface WalletStatusBadgeProps {
  status: WalletConnectionStatus
  isDemoWallet?: boolean
}

export function WalletStatusBadge({
  status,
  isDemoWallet = false,
}: WalletStatusBadgeProps) {
  switch (status) {
    case 'Connected':
      return (
        <Badge
          variant={isDemoWallet ? 'blue' : 'emerald'}
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          {isDemoWallet ? 'Demo Wallet Connected' : 'CIP-30 Connected'}
        </Badge>
      )
    case 'Connecting':
      return (
        <Badge
          variant="amber"
          icon={<Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
        >
          Connecting
        </Badge>
      )
    case 'Connection Rejected':
      return (
        <Badge
          variant="red"
          icon={<ShieldOff className="h-3 w-3" aria-hidden="true" />}
        >
          Connection Rejected
        </Badge>
      )
    case 'Wallet Unavailable':
    case 'Network Mismatch':
    case 'Error':
      return (
        <Badge
          variant="amber"
          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
        >
          {status}
        </Badge>
      )
    case 'Disconnected':
    default:
      return (
        <Badge
          variant="neutral"
          icon={<Wallet className="h-3 w-3" aria-hidden="true" />}
        >
          Disconnected
        </Badge>
      )
  }
}

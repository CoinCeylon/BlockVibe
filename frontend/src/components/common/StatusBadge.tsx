import { CheckCircle2, Clock, Lock, ShieldCheck, Sparkles } from 'lucide-react'
import type { StatusKind } from '../../types/common'
import { Badge } from '../ui'
import type { BadgeVariant } from '../ui'

export interface StatusBadgeProps {
  status: StatusKind
  className?: string
}

interface StatusConfig {
  label: string
  variant: BadgeVariant
  icon?: typeof ShieldCheck
}

const STATUS_MAP: Record<StatusKind, StatusConfig> = {
  open: { label: 'Open for Bids', variant: 'blue', icon: Clock },
  evaluating: { label: 'Evaluating Bids', variant: 'blue', icon: Sparkles },
  awarded: { label: 'Awarded', variant: 'emerald', icon: CheckCircle2 },
  closed: { label: 'Closed', variant: 'neutral' },
  draft: { label: 'Draft', variant: 'neutral' },
  'zk-verified': { label: 'ZK Verified', variant: 'emerald', icon: ShieldCheck },
  'pending-proof': { label: 'Pending Proof', variant: 'amber', icon: Clock },
  'escrow-locked': { label: 'Escrow Locked', variant: 'navy', icon: Lock },
  'escrow-funded': { label: 'Escrow Funded', variant: 'emerald', icon: Lock },
  released: { label: 'Payment Released', variant: 'emerald', icon: CheckCircle2 },
  'ai-checked': { label: 'AI Checked', variant: 'blue', icon: Sparkles },
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = STATUS_MAP[status]
  const Icon = config.icon

  return (
    <Badge
      variant={config.variant}
      size="sm"
      dot={!Icon}
      icon={Icon ? <Icon className="h-3 w-3" aria-hidden="true" /> : undefined}
      className={className}
    >
      {config.label}
    </Badge>
  )
}

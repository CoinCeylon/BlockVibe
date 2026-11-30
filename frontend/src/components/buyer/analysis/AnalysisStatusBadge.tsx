import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileQuestion,
  Loader2,
  XCircle,
} from 'lucide-react'
import type { DocumentAnalysisStatus } from '../../../types/analysis'
import { Badge } from '../../ui'
import type { BadgeVariant } from '../../ui'

export interface AnalysisStatusBadgeProps {
  status: DocumentAnalysisStatus
  className?: string
}

const STATUS_CONFIG: Record<
  DocumentAnalysisStatus,
  { variant: BadgeVariant; icon: typeof Clock; spin?: boolean }
> = {
  'Not Analyzed': { variant: 'neutral', icon: FileQuestion },
  Queued: { variant: 'blue', icon: Clock },
  Processing: { variant: 'blue', icon: Loader2, spin: true },
  'Review Required': { variant: 'amber', icon: AlertTriangle },
  'Review Completed': { variant: 'emerald', icon: CheckCircle2 },
  Failed: { variant: 'red', icon: XCircle },
}

export function AnalysisStatusBadge({
  status,
  className,
}: AnalysisStatusBadgeProps) {
  const cfg = STATUS_CONFIG[status]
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

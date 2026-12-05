import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
  Settings2,
  XCircle,
} from 'lucide-react'
import { useServiceStatus } from '../../hooks/useServiceStatus'
import type { ServiceHealthStatus } from '../../types/integration'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

function getStatusBadge(status: ServiceHealthStatus) {
  switch (status) {
    case 'Connected':
      return (
        <Badge
          variant="emerald"
          icon={<CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
        >
          Connected
        </Badge>
      )
    case 'Demo Mode':
      return (
        <Badge
          variant="amber"
          icon={<FlaskConical className="h-3 w-3" aria-hidden="true" />}
        >
          Demo Mode
        </Badge>
      )
    case 'Not Configured':
      return (
        <Badge
          variant="neutral"
          icon={<Settings2 className="h-3 w-3" aria-hidden="true" />}
        >
          Not Configured
        </Badge>
      )
    case 'Unavailable':
      return (
        <Badge
          variant="red"
          icon={<AlertTriangle className="h-3 w-3" aria-hidden="true" />}
        >
          Unavailable
        </Badge>
      )
    case 'Error':
    default:
      return (
        <Badge
          variant="red"
          icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
        >
          Error
        </Badge>
      )
  }
}

export function ServiceStatusIndicator() {
  const { statuses, isLoading, refresh } = useServiceStatus()

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div>
          <h3 className="text-base font-semibold text-[#0F172A]">
            Module Integration Availability
          </h3>
          <p className="text-xs text-[#64748B]">
            Live configuration and adapter status for Backend API, AI, Midnight,
            and Cardano services.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          isLoading={isLoading}
          onClick={() => void refresh()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Check Status
        </Button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {statuses.map((item) => (
          <div
            key={item.key}
            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#0F172A]">{item.label}</span>
              {getStatusBadge(item.status)}
            </div>
            <p className="mt-1.5 text-[#64748B]">{item.detail}</p>
            <p className="mt-1 text-[11px] font-medium text-[#0F172A]">
              Adapter Maturity: {item.maturity}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}

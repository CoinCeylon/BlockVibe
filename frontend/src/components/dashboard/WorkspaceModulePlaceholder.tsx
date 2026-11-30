import { ArrowLeft, Layers } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge, Button, Card, EmptyState } from '../ui'

export interface WorkspaceModulePlaceholderProps {
  moduleName: string
  routePath: string
  description: string
  icon: LucideIcon
  plannedCapabilities: string[]
  dashboardHomeRoute: string
}

export function WorkspaceModulePlaceholder({
  moduleName,
  routePath,
  description,
  icon,
  plannedCapabilities,
  dashboardHomeRoute,
}: WorkspaceModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <EmptyState
        icon={icon}
        title={`${moduleName} — Upcoming Module`}
        description={description}
        action={
          <Link to={dashboardHomeRoute}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Dashboard Overview
            </Button>
          </Link>
        }
      />

      <Card variant="default" padding="md">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <Layers className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            <span>Planned Functionality ({routePath})</span>
          </div>
          <Badge variant="amber" size="sm">
            Not Implemented Yet
          </Badge>
        </div>

        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {plannedCapabilities.map((item) => (
            <li
              key={item}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-[#64748B]"
            >
              {item}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

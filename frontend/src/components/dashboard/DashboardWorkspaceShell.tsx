import { ArrowRight, CheckCircle2, Info } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Badge, Button, Card, EmptyState, Spinner } from '../ui'

export interface WorkspaceSummaryItem {
  label: string
  statusText: string
  href: string
  icon: LucideIcon
}

export interface DashboardWorkspaceShellProps {
  roleLabel: string
  welcomeHeading: string
  overviewSummary: string
  modules: WorkspaceSummaryItem[]
  emptyStateTitle: string
  emptyStateDescription: string
  emptyStateIcon: LucideIcon
}

export function DashboardWorkspaceShell({
  roleLabel,
  welcomeHeading,
  overviewSummary,
  modules,
  emptyStateTitle,
  emptyStateDescription,
  emptyStateIcon,
}: DashboardWorkspaceShellProps) {
  const { user } = useAuth()
  const [simulateLoading, setSimulateLoading] = useState(false)

  const handlePreviewLoadingState = () => {
    setSimulateLoading(true)
    window.setTimeout(() => {
      setSimulateLoading(false)
    }, 800)
  }

  return (
    <div className="space-y-6">
      {/* Phase 3 Demo Banner */}
      <Card variant="default" padding="md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="emerald" size="sm" dot>
                {roleLabel} Workspace
              </Badge>
              <Badge variant="amber" size="sm">
                Phase 3 Shell · Demo Mode
              </Badge>
            </div>
            <h2 className="text-xl font-bold text-[#0F172A]">
              {welcomeHeading}
            </h2>
            <p className="max-w-2xl text-sm text-[#64748B]">
              {overviewSummary}
            </p>
            {user && (
              <p className="pt-1 text-xs text-[#64748B]">
                Signed in as{' '}
                <span className="font-semibold text-[#0F172A]">
                  {user.fullName}
                </span>{' '}
                ({user.organizationName})
              </p>
            )}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handlePreviewLoadingState}
            disabled={simulateLoading}
          >
            {simulateLoading ? 'Loading Preview...' : 'Preview Loading State'}
          </Button>
        </div>
      </Card>

      {/* Reusable Cards & Loading State */}
      {simulateLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-10">
            <Spinner size="lg" label="Loading workspace overview" />
            <p className="text-sm font-medium text-[#64748B]">
              Simulating workspace data fetch...
            </p>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.label} variant="default" padding="md" hoverable>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-[#10B981]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="neutral" size="sm">
                      Placeholder
                    </Badge>
                  </div>

                  <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                    {item.label}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    {item.statusText}
                  </p>

                  <Link
                    to={item.href}
                    className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#059669] hover:underline"
                  >
                    <span>Open Route</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </Card>
              )
            })}
          </div>

          <EmptyState
            icon={emptyStateIcon}
            title={emptyStateTitle}
            description={emptyStateDescription}
            action={
              <div className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-[#2563EB]">
                <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Full workflow data, AI analysis, Midnight proofs and Cardano
                  escrow actions will arrive in upcoming phases.
                </span>
              </div>
            }
          />

          <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B]">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#10B981]"
              aria-hidden="true"
            />
            <span>
              Phase 3 navigation, role protection and shared layout are active.
              All sidebar routes render inside this shared dashboard shell.
            </span>
          </div>
        </>
      )}
    </div>
  )
}

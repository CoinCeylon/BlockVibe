import { BookOpen } from 'lucide-react'
import { useState } from 'react'
import { DemoWalkthroughModal } from '../../components/common/DemoWalkthroughModal'
import { WorkspaceModulePlaceholder } from '../../components/dashboard/WorkspaceModulePlaceholder'
import { ServiceStatusIndicator } from '../../components/integration/ServiceStatusIndicator'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ROLE_HOME_ROUTES } from '../../constants/routes'
import type { WorkspaceModuleMetadata } from '../../data/workspacePlaceholders'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'

export interface WorkspaceSectionPageProps {
  module: WorkspaceModuleMetadata
}

const ROLE_PORTAL_LABELS = {
  buyer: 'Buyer Portal',
  supplier: 'Supplier Portal',
  auditor: 'Auditor Portal',
} as const

export function WorkspaceSectionPage({ module }: WorkspaceSectionPageProps) {
  const homeRoute = ROLE_HOME_ROUTES[module.role]
  const { isDemoMode } = useIntegrationMode()
  const [guideOpen, setGuideOpen] = useState(false)

  return (
    <DashboardLayout
      title={module.title}
      subtitle={module.description}
      breadcrumbs={[
        { label: ROLE_PORTAL_LABELS[module.role], href: homeRoute },
        { label: module.title },
      ]}
    >
      <div className="space-y-6">
        <WorkspaceModulePlaceholder
          moduleName={module.title}
          routePath={module.path}
          description={module.description}
          icon={module.icon}
          plannedCapabilities={module.plannedCapabilities}
          dashboardHomeRoute={homeRoute}
        />

        <ServiceStatusIndicator />

        {isDemoMode ? (
          <Card padding="md" className="border-[#E2E8F0] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Competition Demo Walkthrough &amp; Store Reset
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  Review the 15-step hackathon showcase flow or safely restore
                  initial synthetic fixtures (Demo Mode only).
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                leftIcon={
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={() => setGuideOpen(true)}
              >
                Open Demo Guide &amp; Reset
              </Button>
            </div>
          </Card>
        ) : null}
      </div>

      <DemoWalkthroughModal
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </DashboardLayout>
  )
}

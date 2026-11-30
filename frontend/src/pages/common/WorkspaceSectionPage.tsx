import { WorkspaceModulePlaceholder } from '../../components/dashboard/WorkspaceModulePlaceholder'
import { DashboardLayout } from '../../components/layout'
import { ROLE_HOME_ROUTES } from '../../constants/routes'
import type { WorkspaceModuleMetadata } from '../../data/workspacePlaceholders'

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

  return (
    <DashboardLayout
      title={module.title}
      subtitle={module.description}
      breadcrumbs={[
        { label: ROLE_PORTAL_LABELS[module.role], href: homeRoute },
        { label: module.title },
      ]}
    >
      <WorkspaceModulePlaceholder
        moduleName={module.title}
        routePath={module.path}
        description={module.description}
        icon={module.icon}
        plannedCapabilities={module.plannedCapabilities}
        dashboardHomeRoute={homeRoute}
      />
    </DashboardLayout>
  )
}

import {
  FileCheck2,
  FileSearch,
  Settings,
  ShieldCheck,
  Vault,
} from 'lucide-react'
import { DashboardWorkspaceShell } from '../../components/dashboard/DashboardWorkspaceShell'
import { DashboardLayout } from '../../components/layout'
import { ROUTES } from '../../constants/routes'

export function AuditorDashboardPage() {
  return (
    <DashboardLayout
      title="Auditor Dashboard"
      subtitle="Overview shell for inspecting procurement compliance, zero-knowledge proof attestations and Cardano escrow transactions."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Dashboard' },
      ]}
    >
      <DashboardWorkspaceShell
        roleLabel="Auditor"
        welcomeHeading="Independent Audit & Oversight Workspace"
        overviewSummary="Preview the read-only audit modules for procurement records, Midnight proof attestations, Cardano escrow logs and exportable audit reports."
        emptyStateIcon={FileCheck2}
        emptyStateTitle="No audit trails loaded in Phase 3"
        emptyStateDescription="Read-only procurement logs, zero-knowledge attestation verification and Cardano settlement inspection will be enabled in upcoming phases."
        modules={[
          {
            label: 'Procurement Records',
            statusText: 'Review tender rules, bid timestamps and award criteria.',
            href: ROUTES.AUDITOR_PROCUREMENT_RECORDS,
            icon: FileSearch,
          },
          {
            label: 'Verification Records',
            statusText: 'Inspect Midnight ZK eligibility attestations without raw data.',
            href: ROUTES.AUDITOR_VERIFICATION_RECORDS,
            icon: ShieldCheck,
          },
          {
            label: 'Escrow Transactions',
            statusText: 'Verify Cardano escrow funding and milestone release events.',
            href: ROUTES.AUDITOR_ESCROW_TRANSACTIONS,
            icon: Vault,
          },
          {
            label: 'Audit Reports',
            statusText: 'Compile verifiable compliance summaries for institutions.',
            href: ROUTES.AUDITOR_REPORTS,
            icon: FileCheck2,
          },
          {
            label: 'Settings',
            statusText: 'Manage demo auditor profile and notification preferences.',
            href: ROUTES.AUDITOR_SETTINGS,
            icon: Settings,
          },
        ]}
      />
    </DashboardLayout>
  )
}

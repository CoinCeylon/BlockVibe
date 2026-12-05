import { RefreshCw } from 'lucide-react'
import { AuditTimeline } from '../../components/audit/AuditTimeline'
import { AuditActivityChart } from '../../components/auditor/dashboard/AuditActivityChart'
import { AuditorQuickActions } from '../../components/auditor/dashboard/AuditorQuickActions'
import { AuditorStats } from '../../components/auditor/dashboard/AuditorStats'
import { AuditorWelcome } from '../../components/auditor/dashboard/AuditorWelcome'
import { ProcurementStatusChart } from '../../components/auditor/dashboard/ProcurementStatusChart'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditorOverview } from '../../hooks/useAuditRecords'

export function AuditorDashboardPage() {
  const { summaries, events, isLoading, error, pendingModulesNotice, reload } =
    useAuditorOverview()

  return (
    <DashboardLayout
      title="Auditor Dashboard"
      subtitle="Read-only institutional oversight across tenders, eligibility verifications, product acceptance, and escrow settlement."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Dashboard' },
      ]}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        <AuditorWelcome />

        {pendingModulesNotice && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
            <span className="font-semibold">Integration Status:</span>{' '}
            {pendingModulesNotice}
          </div>
        )}

        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <>
            <AuditorStats summaries={summaries} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <ProcurementStatusChart summaries={summaries} />
              <AuditActivityChart summaries={summaries} />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2">
                <AuditTimeline
                  events={events}
                  title="Recent Authorized Audit Activity"
                  maxItems={8}
                />
              </div>
              <AuditorQuickActions />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

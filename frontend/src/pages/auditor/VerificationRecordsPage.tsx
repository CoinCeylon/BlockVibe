import { RefreshCw } from 'lucide-react'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { VerificationAuditTable } from '../../components/auditor/verification/VerificationAuditTable'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditorOverview } from '../../hooks/useAuditRecords'

export function VerificationRecordsPage() {
  const { verifications, isLoading, error, reload } = useAuditorOverview()

  return (
    <DashboardLayout
      title="Verification Records"
      subtitle="Read-only inspection of supplier eligibility verification outcomes without exposing confidential credentials."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Verification Records' },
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
        <DisclosureNotice
          title="Privacy-Preserving Verification Oversight"
          description="Displays requirement category, verification status, source label, and genuine proof references only when available. Raw supplier financial figures, tax filings, and private attributes remain hidden."
        />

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
          <VerificationAuditTable records={verifications} />
        )}
      </div>
    </DashboardLayout>
  )
}

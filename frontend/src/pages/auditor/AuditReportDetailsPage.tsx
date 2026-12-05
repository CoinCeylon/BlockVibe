import { ArrowLeft, FileCheck2 } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { AuditReportPreview } from '../../components/auditor/reports/AuditReportPreview'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useAuditReport } from '../../hooks/useAuditReport'

export function AuditReportDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { report, isLoading, error } = useAuditReport(id)

  return (
    <DashboardLayout
      title={
        report
          ? `Audit Report — ${report.detail.summary.tenderReference}`
          : 'Audit Report Preview'
      }
      subtitle="Print-friendly procurement assurance report with explicit demo source labelling."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Audit Reports', href: ROUTES.AUDITOR_REPORTS },
        { label: report?.reportReference ?? 'Report Preview' },
      ]}
      actions={
        <Link to={ROUTES.AUDITOR_REPORTS}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            All Reports
          </Button>
        </Link>
      }
    >
      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          {error}
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner />
        </div>
      ) : !report ? (
        <EmptyState
          icon={FileCheck2}
          title="Audit report unavailable"
          description="Select a procurement record from Auditor Reports to generate an assurance preview."
        />
      ) : (
        <AuditReportPreview report={report} />
      )}
    </DashboardLayout>
  )
}

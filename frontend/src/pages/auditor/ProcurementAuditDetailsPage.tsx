import { ArrowLeft, FileCheck2, FileSearch } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { AuditTimeline } from '../../components/audit/AuditTimeline'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { AuditorBackendOversightPanel } from '../../components/auditor/procurement/AuditorBackendOversightPanel'
import { ProcurementAuditOverview } from '../../components/auditor/procurement/ProcurementAuditOverview'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import { getAuditorReportDetailsRoute, ROUTES } from '../../constants/routes'
import { useProcurementAuditDetails } from '../../hooks/useAuditRecords'
import { useAuditorTenderOversight } from '../../hooks/useAuditorTenderOversight'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'

export function ProcurementAuditDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const { detail, isLoading, error } = useProcurementAuditDetails(id)
  const oversight = useAuditorTenderOversight({
    tenderId: isIntegrationMode ? (id ?? null) : null,
  })

  return (
    <DashboardLayout
      title={
        detail
          ? `Procurement Audit — ${detail.summary.tenderReference}`
          : 'Procurement Audit Details'
      }
      subtitle={
        detail
          ? `${detail.summary.tenderTitle} • ${detail.summary.purchasingOrganization}`
          : 'End-to-end read-only lifecycle inspection.'
      }
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        {
          label: 'Procurement Records',
          href: ROUTES.AUDITOR_PROCUREMENT_RECORDS,
        },
        { label: detail?.summary.tenderReference ?? 'Audit Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.AUDITOR_PROCUREMENT_RECORDS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              All Records
            </Button>
          </Link>
          {detail ? (
            <Link to={getAuditorReportDetailsRoute(detail.summary.tenderId)}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={
                  <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                }
              >
                Generate Audit Report
              </Button>
            </Link>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : !detail ? (
          <EmptyState
            icon={FileSearch}
            title="Procurement audit record not found"
            description="Return to Auditor Procurement Records to select a tender."
          />
        ) : (
          <>
            <DisclosureNotice description={detail.disclosureNotice} />
            {isIntegrationMode && (
              <AuditorBackendOversightPanel
                tenderId={id ?? null}
                records={oversight.records}
                eventsPage={oversight.eventsPage}
                isEndpointEnabled={oversight.isAuditorEndpointEnabled}
                isLoading={oversight.isLoading}
                error={oversight.error}
                onRefresh={() => void oversight.reload()}
                onNextEventsPage={oversight.goToNextPage}
                onPrevEventsPage={oversight.goToPrevPage}
              />
            )}
            <ProcurementAuditOverview detail={detail} />
            <AuditTimeline
              events={detail.auditTimeline}
              title="Complete Procurement Lifecycle Audit Timeline"
              maxItems={50}
            />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

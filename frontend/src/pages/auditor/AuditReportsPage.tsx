import { ArrowRight, FileCheck2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DisclosureNotice } from '../../components/audit/DisclosureNotice'
import { DashboardLayout } from '../../components/layout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Spinner } from '../../components/ui/Spinner'
import { getAuditorReportDetailsRoute, ROUTES } from '../../constants/routes'
import { useAuditorOverview } from '../../hooks/useAuditRecords'

export function AuditReportsPage() {
  const { summaries, isLoading, error } = useAuditorOverview()

  return (
    <DashboardLayout
      title="Audit Reports"
      subtitle="Select a procurement record to compile a print-ready assurance report and CSV audit export."
      breadcrumbs={[
        { label: 'Auditor Portal', href: ROUTES.AUDITOR_DASHBOARD },
        { label: 'Audit Reports' },
      ]}
    >
      <div className="space-y-6">
        <DisclosureNotice
          title="Assurance Report Scope & Export Safeguards"
          description="Reports compile permitted tender rules, verification outcomes, inspection results, and escrow settlements while excluding confidential supplier documents and raw private credentials."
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
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {summaries.map((item) => (
              <Card key={item.tenderId} padding="md" className="border-[#E2E8F0] bg-white">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[#0F172A]">
                        {item.tenderReference}
                      </span>
                      <Badge variant="neutral">{item.tenderStatus}</Badge>
                      {item.hasFlaggedIssue ? (
                        <Badge variant="amber">Flagged</Badge>
                      ) : null}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-[#0F172A]">
                      {item.tenderTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {item.purchasingOrganization} • Delivery:{' '}
                      {item.deliveryStatus} • Escrow: {item.settlementStatus}
                    </p>
                  </div>
                  <FileCheck2
                    className="h-5 w-5 shrink-0 text-[#059669]"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-4 flex justify-end border-t border-[#E2E8F0] pt-3">
                  <Link to={getAuditorReportDetailsRoute(item.tenderId)}>
                    <Button
                      variant="primary"
                      size="sm"
                      rightIcon={
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      }
                    >
                      Open Report Preview
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}

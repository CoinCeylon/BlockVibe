import { AlertTriangle, ArrowRight, FileSearch } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getAuditorProcurementDetailsRoute } from '../../../constants/routes'
import type { AuditorProcurementRecordSummary } from '../../../types/audit'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'

interface ProcurementAuditTableProps {
  summaries: AuditorProcurementRecordSummary[]
}

export function ProcurementAuditTable({
  summaries,
}: ProcurementAuditTableProps) {
  if (summaries.length === 0) {
    return (
      <Card padding="lg" className="border-[#E2E8F0] bg-white">
        <EmptyState
          icon={FileSearch}
          title="No procurement audit records match filters"
          description="Try broadening your search, date range, or category filter."
        />
      </Card>
    )
  }

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
              <th className="py-2.5 pr-3 font-semibold">Tender Reference</th>
              <th className="py-2.5 pr-3 font-semibold">Title &amp; Org</th>
              <th className="py-2.5 pr-3 font-semibold">Method</th>
              <th className="py-2.5 pr-3 font-semibold">Quotations</th>
              <th className="py-2.5 pr-3 font-semibold">Evaluation</th>
              <th className="py-2.5 pr-3 font-semibold">Award</th>
              <th className="py-2.5 pr-3 font-semibold">Delivery</th>
              <th className="py-2.5 pr-3 font-semibold">Settlement</th>
              <th className="py-2.5 text-right font-semibold">Audit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {summaries.map((item) => (
              <tr key={item.tenderId} className="hover:bg-[#F8FAFC]">
                <td className="py-3 pr-3">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {item.tenderReference}
                    </span>
                    {item.hasFlaggedIssue ? (
                      <AlertTriangle
                        className="h-3.5 w-3.5 text-amber-600"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <Badge variant="neutral" size="sm">
                    {item.tenderStatus}
                  </Badge>
                </td>
                <td className="py-3 pr-3">
                  <p className="font-semibold text-[#0F172A]">
                    {item.tenderTitle}
                  </p>
                  <p className="text-[11px] text-[#64748B]">
                    {item.purchasingOrganization} • {item.category}
                  </p>
                </td>
                <td className="py-3 pr-3 text-[#0F172A]">
                  {item.selectionMethod}
                </td>
                <td className="py-3 pr-3 font-semibold text-[#0F172A]">
                  {item.submittedQuotationCount ?? 'Pending API'}
                </td>
                <td className="py-3 pr-3">
                  <Badge
                    variant={
                      item.evaluationStatus === 'Completed'
                        ? 'emerald'
                        : 'neutral'
                    }
                  >
                    {item.evaluationStatus}
                  </Badge>
                </td>
                <td className="py-3 pr-3">
                  <Badge
                    variant={
                      item.awardStatus === 'Not Awarded' ? 'neutral' : 'blue'
                    }
                  >
                    {item.awardStatus}
                  </Badge>
                </td>
                <td className="py-3 pr-3 text-[#64748B]">
                  {item.deliveryStatus}
                </td>
                <td className="py-3 pr-3 text-[#64748B]">
                  {item.settlementStatus}
                </td>
                <td className="py-3 text-right">
                  <Link to={getAuditorProcurementDetailsRoute(item.tenderId)}>
                    <Button
                      variant="outline"
                      size="sm"
                      rightIcon={
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      }
                    >
                      View Audit
                    </Button>
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

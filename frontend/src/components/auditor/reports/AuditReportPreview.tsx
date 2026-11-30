import { AlertTriangle, Download, Printer } from 'lucide-react'
import type { ProcurementAuditReportData } from '../../../types/report'
import { buildAuditEventsCsv, downloadCsvFile } from '../../../utils/reportExport'
import { formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { formatTada } from '../../../utils/transactionFormatters'
import { Badge } from '../../ui/Badge'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

interface AuditReportPreviewProps {
  report: ProcurementAuditReportData
}

export function AuditReportPreview({ report }: AuditReportPreviewProps) {
  const { detail } = report

  const handlePrint = () => {
    window.print()
  }

  const handleExportCsv = () => {
    const csv = buildAuditEventsCsv(detail.auditTimeline)
    downloadCsvFile(`${report.reportReference}-audit-events.csv`, csv)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-xs text-[#64748B]">
          Formatted for print / browser Save as PDF and formula-safe CSV audit
          exports. Raw confidential files and private credentials are excluded.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handleExportCsv}
          >
            Export Audit CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Printer className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={handlePrint}
          >
            Print / Save as PDF
          </Button>
        </div>
      </div>

      <Card padding="lg" className="border-[#E2E8F0] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="text-lg font-bold text-[#0F172A]">
              Fair<span className="text-[#10B981]">Tender</span> Procurement
              Assurance Report
            </p>
            <p className="text-xs text-[#64748B]">
              {detail.summary.tenderReference} — {detail.summary.tenderTitle}
            </p>
          </div>
          <div className="text-right text-xs">
            <p className="font-mono font-semibold text-[#0F172A]">
              {report.reportReference}
            </p>
            <p className="text-[#64748B]">
              Generated: {formatDateTime(report.generatedAt)}
            </p>
            <p className="text-[#64748B]">Prepared by: {report.generatedBy}</p>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-semibold">Data Source &amp; Demo Limitations</p>
          <p className="mt-0.5">{report.limitationsStatement}</p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <h4 className="font-semibold text-[#0F172A]">
              Tender &amp; Evaluation Justification
            </h4>
            <p className="mt-1.5 text-[#64748B]">
              Organization: {detail.summary.purchasingOrganization}
            </p>
            <p className="text-[#64748B]">
              Budget Ceiling: {formatLkr(detail.publishedRules.maxBudgetLkr)}
            </p>
            <p className="text-[#64748B]">
              Selection Method: {detail.publishedRules.evaluationMethod}
            </p>
            <p className="text-[#64748B]">
              Submissions Considered: {detail.evaluatedCount} of{' '}
              {detail.summary.submittedQuotationCount} (AI Reviews:{' '}
              {detail.aiReviewCount})
            </p>
            <p className="mt-1 text-[#0F172A]">
              Eligibility Summary: {detail.verifiedChecksCount} verified,{' '}
              {detail.failedOrPendingChecksCount} pending/failed
            </p>
            <p className="text-[#0F172A]">{detail.integrityStatusLabel}</p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <h4 className="font-semibold text-[#0F172A]">
              Contract, Delivery &amp; Settlement Summary
            </h4>
            <p className="mt-1.5 text-[#0F172A]">
              Award:{' '}
              {detail.awardDecision.isAwarded
                ? `${detail.awardDecision.contractReference} — ${detail.awardDecision.awardedSupplierName} (${formatLkr(detail.awardDecision.awardedAmountLkr ?? 0)})`
                : 'Not Awarded'}
            </p>
            <p className="mt-1 text-[#64748B]">
              Delivery: {detail.deliverySummary.deliveryReference ?? 'N/A'} (
              {detail.deliverySummary.status})
            </p>
            <p className="text-[#64748B]">
              Inspection: {detail.deliverySummary.inspectionOutcome ?? 'Pending'}
            </p>
            <p className="mt-1 text-[#64748B]">
              Escrow: {detail.settlementSummary.escrowReference ?? 'N/A'} —{' '}
              {detail.settlementSummary.status}
              {detail.settlementSummary.settlementAmountTada !== null
                ? ` (${formatTada(detail.settlementSummary.settlementAmountTada)})`
                : ''}
            </p>
          </div>
        </div>

        {report.flaggedIssues.length > 0 ? (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              Flagged Compliance / Operational Findings
            </div>
            <ul className="mt-1 list-disc pl-5">
              {report.flaggedIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-6">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[#0F172A]">
              Audit Event History ({detail.auditTimeline.length})
            </h4>
            <Badge variant="neutral">Synthetic / Application Logs</Badge>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2 pr-3 font-semibold">Timestamp</th>
                  <th className="py-2 pr-3 font-semibold">Event</th>
                  <th className="py-2 pr-3 font-semibold">Actor</th>
                  <th className="py-2 pr-3 font-semibold">Outcome</th>
                  <th className="py-2 font-semibold">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {detail.auditTimeline.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2 pr-3 text-[#64748B]">
                      {formatDateTime(ev.timestamp)}
                    </td>
                    <td className="py-2 pr-3 font-medium text-[#0F172A]">
                      {ev.eventType}
                    </td>
                    <td className="py-2 pr-3 text-[#0F172A]">{ev.actor}</td>
                    <td className="py-2 pr-3 text-[#64748B]">{ev.outcome}</td>
                    <td className="py-2 text-[#64748B]">{ev.sourceType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  )
}

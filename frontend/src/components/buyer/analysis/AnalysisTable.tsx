import { Eye, Lock, Play, RefreshCw, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerAnalysisDetailsRoute } from '../../../constants/routes'
import type { DocumentAnalysisRecord } from '../../../types/analysis'
import type { QuotationRecord } from '../../../types/quotation'
import { countFlaggedInconsistencies } from '../../../utils/requirementMatcher'
import { Badge, Button, Card } from '../../ui'
import { AnalysisStatusBadge } from './AnalysisStatusBadge'

export interface AnalysisTableProps {
  records: DocumentAnalysisRecord[]
  quotationsById: Map<string, QuotationRecord>
  busyQuotationId: string | null
  onRunDemoAnalysis: (quotationId: string) => void
}

export function AnalysisTable({
  records,
  quotationsById,
  busyQuotationId,
  onRunDemoAnalysis,
}: AnalysisTableProps) {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Quotation / Submission</th>
              <th className="px-4 py-3.5">Tender &amp; Supplier</th>
              <th className="px-4 py-3.5">Document</th>
              <th className="px-4 py-3.5">Analysis Status</th>
              <th className="px-4 py-3.5">Extracted</th>
              <th className="px-4 py-3.5">Findings</th>
              <th className="px-4 py-3.5">Review</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {records.map((record) => {
              const quotation = quotationsById.get(record.quotationId)
              const isPreDeadline = Boolean(quotation?.isSealedPreDeadline)
              const isBusy = busyQuotationId === record.quotationId
              const flaggedCount = countFlaggedInconsistencies(record)
              const extractedCount = isPreDeadline
                ? 0
                : record.extractedFields.filter(
                    (f) =>
                      (f.reviewedValue ?? f.originalExtractedValue) !== null &&
                      String(
                        f.reviewedValue ?? f.originalExtractedValue,
                      ).trim() !== '',
                  ).length

              return (
                <tr key={record.id} className="hover:bg-[#F8FAFC]/80">
                  <td className="px-5 py-4 whitespace-nowrap">
                    <p className="font-mono text-xs font-semibold text-[#0F172A]">
                      {isPreDeadline
                        ? record.submissionReference
                        : record.quotationReference}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {isPreDeadline
                        ? 'Sealed Ref (Pre-Deadline)'
                        : record.submissionReference}
                    </p>
                  </td>

                  <td className="max-w-xs px-4 py-4">
                    <p className="font-mono text-[11px] font-semibold text-[#059669]">
                      {record.tenderReference}
                    </p>
                    {isPreDeadline ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[#64748B]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Supplier Sealed (Pre-Deadline)</span>
                      </p>
                    ) : (
                      <p className="line-clamp-1 text-xs font-semibold text-[#0F172A]">
                        {quotation?.supplierInfo.organizationName ??
                          'Authorized Supplier'}
                      </p>
                    )}
                  </td>

                  <td className="max-w-[200px] px-4 py-4">
                    <p className="truncate text-xs font-medium text-[#0F172A]">
                      {isPreDeadline
                        ? 'Sealed Package (Hidden)'
                        : record.documentName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      {record.documentType}
                    </p>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    {isPreDeadline ? (
                      <Badge
                        variant="navy"
                        size="sm"
                        icon={<Lock className="h-3 w-3" aria-hidden="true" />}
                      >
                        Sealed Pre-Deadline
                      </Badge>
                    ) : (
                      <AnalysisStatusBadge status={record.status} />
                    )}
                  </td>

                  <td className="px-4 py-4 text-xs font-semibold whitespace-nowrap text-[#0F172A]">
                    {isPreDeadline ? '—' : `${extractedCount} fields`}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    {isPreDeadline ? (
                      <span className="text-xs text-[#64748B]">—</span>
                    ) : flaggedCount > 0 ? (
                      <Badge variant="amber" size="sm">
                        {flaggedCount} flagged
                      </Badge>
                    ) : (
                      <span className="text-xs text-[#64748B]">0 open</span>
                    )}
                  </td>

                  <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                    {isPreDeadline
                      ? 'Locked pre-deadline'
                      : record.status === 'Review Completed'
                        ? 'Completed'
                        : record.status === 'Review Required'
                          ? 'Needs Review'
                          : 'Pending'}
                  </td>

                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1.5">
                      <Link
                        to={getBuyerAnalysisDetailsRoute(record.quotationId)}
                      >
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                        >
                          {isPreDeadline ? 'Inspect Lock' : 'View / Review'}
                        </Button>
                      </Link>

                      {!isPreDeadline && record.status === 'Not Analyzed' && (
                        <Button
                          variant="primary"
                          size="sm"
                          isLoading={isBusy}
                          onClick={() => onRunDemoAnalysis(record.quotationId)}
                          leftIcon={
                            <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                        >
                          Run Demo Analysis
                        </Button>
                      )}

                      {!isPreDeadline && record.status === 'Failed' && (
                        <Button
                          variant="danger"
                          size="sm"
                          isLoading={isBusy}
                          onClick={() => onRunDemoAnalysis(record.quotationId)}
                          leftIcon={
                            <RefreshCw
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          Retry Analysis
                        </Button>
                      )}

                      {!isPreDeadline &&
                        (record.status === 'Review Required' ||
                          record.status === 'Review Completed') && (
                          <Link
                            to={getBuyerAnalysisDetailsRoute(
                              record.quotationId,
                            )}
                          >
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={
                                <Sparkles
                                  className="h-3.5 w-3.5 text-[#10B981]"
                                  aria-hidden="true"
                                />
                              }
                            >
                              Review
                            </Button>
                          </Link>
                        )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

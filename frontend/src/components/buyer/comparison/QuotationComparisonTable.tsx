import { AlertTriangle, Award, CheckCircle2, Eye, XCircle } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerAnalysisDetailsRoute } from '../../../constants/routes'
import type { ComparisonRow } from '../../../types/comparison'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '../../ui'
import { AnalysisStatusBadge } from '../analysis/AnalysisStatusBadge'

export interface QuotationComparisonTableProps {
  rows: ComparisonRow[]
  maxBudget: number
  minWarrantyYears: number
  maxDeliveryDays: number
}

export function QuotationComparisonTable({
  rows,
  maxBudget,
  minWarrantyYears,
  maxDeliveryDays,
}: QuotationComparisonTableProps) {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="border-b border-[#E2E8F0] px-5 py-4">
        <CardHeader className="mb-0">
          <CardTitle>Post-Deadline Quotation Comparison Matrix</CardTitle>
          <CardDescription>
            Sorted by quoted price. Preliminary numerical qualification does not
            constitute final award or Midnight ZK verification.
          </CardDescription>
        </CardHeader>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Supplier &amp; Ref</th>
              <th className="px-4 py-3.5">Total Price (LKR)</th>
              <th className="px-4 py-3.5">Warranty</th>
              <th className="px-4 py-3.5">Delivery</th>
              <th className="px-4 py-3.5">Documents</th>
              <th className="px-4 py-3.5">AI Review</th>
              <th className="px-4 py-3.5">Preliminary Rule Check</th>
              <th className="px-5 py-3.5 text-right">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((row) => {
              const withinBudget = row.totalPriceLkr <= maxBudget
              const meetsWarranty = row.warrantyYears >= minWarrantyYears
              const meetsDelivery = row.deliveryDays <= maxDeliveryDays

              return (
                <tr
                  key={row.quotationId}
                  className={
                    row.isLowestQualifiedPreliminaryPrice
                      ? 'bg-emerald-50/40'
                      : 'hover:bg-[#F8FAFC]'
                  }
                >
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#0F172A]">
                        {row.supplierName}
                      </span>
                      {row.isLowestQualifiedPreliminaryPrice && (
                        <Badge
                          variant="emerald"
                          size="sm"
                          icon={<Award className="h-3 w-3" aria-hidden="true" />}
                        >
                          Lowest Qualified (Prelim.)
                        </Badge>
                      )}
                      {row.isLowestOverallPrice &&
                        !row.isLowestQualifiedPreliminaryPrice && (
                          <Badge variant="amber" size="sm">
                            Lowest Price (Fails Rule)
                          </Badge>
                        )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-[#64748B]">
                      {row.quotationReference} · {row.submissionReference}
                    </p>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <p className="text-sm font-bold text-[#0F172A]">
                      {formatLkr(row.totalPriceLkr)}
                    </p>
                    <p
                      className={`text-[11px] ${
                        withinBudget ? 'text-[#059669]' : 'text-red-600'
                      }`}
                    >
                      {withinBudget ? 'Within budget' : 'Exceeds budget'}
                    </p>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        meetsWarranty ? 'text-[#059669]' : 'text-red-600'
                      }`}
                    >
                      {meetsWarranty ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {row.warrantyYears} {row.warrantyYears === 1 ? 'year' : 'years'}
                    </span>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        meetsDelivery ? 'text-[#059669]' : 'text-red-600'
                      }`}
                    >
                      {meetsDelivery ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {row.deliveryDays} days
                    </span>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-[#64748B]">
                    {row.supportingDocumentsStatus}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    <AnalysisStatusBadge status={row.analysisStatus} />
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap">
                    {row.passesNumericalRequirements ? (
                      <Badge
                        variant="emerald"
                        size="sm"
                        icon={
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        }
                      >
                        {row.preliminaryEligibilityStatus}
                      </Badge>
                    ) : row.failedRequirementsCount > 0 ? (
                      <Badge
                        variant="red"
                        size="sm"
                        icon={<XCircle className="h-3 w-3" aria-hidden="true" />}
                      >
                        {row.preliminaryEligibilityStatus}
                      </Badge>
                    ) : (
                      <Badge
                        variant="amber"
                        size="sm"
                        icon={
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        }
                      >
                        {row.preliminaryEligibilityStatus}
                      </Badge>
                    )}
                  </td>

                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <Link to={getBuyerAnalysisDetailsRoute(row.quotationId)}>
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        AI Review
                      </Button>
                    </Link>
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

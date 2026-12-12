import { Ban, Edit3, Eye, Play, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierEditQuotationRoute,
  getSupplierQuotationDetailsRoute,
} from '../../../constants/routes'
import type { QuotationRecord } from '../../../types/quotation'
import { getDeadlineRemainingInfo } from '../../../utils/quotationCalculations'
import {
  formatNullableIsoTimestamp,
  formatQuotationSummaryTotal,
} from '../../../utils/quotationMappers'
import { QuotationStatusBadge } from '../../buyer/quotations/QuotationStatusBadge'
import { Button, Card } from '../../ui'

export interface SupplierQuotationTableProps {
  quotations: QuotationRecord[]
  busyId: string | null
  integrationMode?: boolean
  onRequestDeleteDraft: (quotation: QuotationRecord) => void
  onRequestWithdraw: (quotation: QuotationRecord) => void
}

export function SupplierQuotationTable({
  quotations,
  busyId,
  integrationMode = false,
  onRequestDeleteDraft,
  onRequestWithdraw,
}: SupplierQuotationTableProps) {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Quotation Ref</th>
              <th className="px-4 py-3.5">Tender &amp; Buyer</th>
              <th className="px-4 py-3.5">Quoted Amount</th>
              <th className="px-4 py-3.5">Submitted</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5">Verification</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {quotations.map((quotation) => {
              const isIntegrationRecord =
                integrationMode || Boolean(quotation.isIntegrationRecord)
              const isDraft = quotation.status === 'Draft'
              const deadline = quotation.tenderDeadline
                ? getDeadlineRemainingInfo(quotation.tenderDeadline)
                : { isExpired: true, label: 'Pending' }
              const canWithdraw =
                !isIntegrationRecord &&
                !deadline.isExpired &&
                ['Submitted', 'Sealed', 'Verification Pending'].includes(
                  quotation.status,
                )
              const isBusy = busyId === quotation.id

              return (
                <tr key={quotation.id} className="hover:bg-[#F8FAFC]/80">
                  <td className="px-5 py-4 font-mono text-xs font-semibold whitespace-nowrap text-[#0F172A]">
                    {quotation.quotationReference}
                  </td>
                  <td className="max-w-xs px-4 py-4">
                    <Link
                      to={getSupplierQuotationDetailsRoute(quotation.id)}
                      className="line-clamp-1 font-semibold text-[#0F172A] hover:text-[#059669] hover:underline"
                    >
                      {quotation.tenderTitle}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {quotation.tenderReference} · {quotation.purchasingOrganization}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs font-bold whitespace-nowrap text-[#0F172A]">
                    {formatQuotationSummaryTotal(quotation)}
                  </td>
                  <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                    {formatNullableIsoTimestamp(
                      quotation.submittedAt,
                      isIntegrationRecord ? 'Not submitted' : 'Draft (Unsubmitted)',
                    )}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap">
                    <QuotationStatusBadge
                      status={quotation.status}
                      confirmedBy={quotation.confirmedBy}
                      submittedAt={quotation.submittedAt}
                    />
                  </td>
                  <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                    {isIntegrationRecord
                      ? 'Pending Midnight API'
                      : quotation.verificationStatus}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex justify-end gap-1.5">
                      <Link to={getSupplierQuotationDetailsRoute(quotation.id)}>
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                        >
                          View
                        </Button>
                      </Link>

                      {isDraft && isIntegrationRecord && !quotation.confirmedBy && (
                        <Link to={getSupplierEditQuotationRoute(quotation.id)}>
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={
                              <Edit3
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            Edit Draft
                          </Button>
                        </Link>
                      )}

                      {isDraft && !isIntegrationRecord && (
                        <>
                          <Link to={getSupplierEditQuotationRoute(quotation.id)}>
                            <Button
                              variant="primary"
                              size="sm"
                              leftIcon={
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                              }
                            >
                              Continue
                            </Button>
                          </Link>
                          <Link to={getSupplierEditQuotationRoute(quotation.id)}>
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={
                                <Edit3
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              }
                            >
                              Edit
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => onRequestDeleteDraft(quotation)}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            leftIcon={
                              <Trash2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            Delete
                          </Button>
                        </>
                      )}

                      {canWithdraw && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          onClick={() => onRequestWithdraw(quotation)}
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          leftIcon={
                            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                          }
                        >
                          Withdraw
                        </Button>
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

import { Eye, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerQuotationDetailsRoute } from '../../../constants/routes'
import type { QuotationRecord } from '../../../types/quotation'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'
import { QuotationStatusBadge } from './QuotationStatusBadge'

export interface QuotationTableProps {
  quotations: QuotationRecord[]
}

export function QuotationTable({ quotations }: QuotationTableProps) {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Submission Ref</th>
              <th className="px-4 py-3.5">Tender</th>
              <th className="px-4 py-3.5">Submitted</th>
              <th className="px-4 py-3.5">Documents</th>
              <th className="px-4 py-3.5">Quotation Status</th>
              <th className="px-4 py-3.5">Verification</th>
              <th className="px-5 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {quotations.map((quotation) => (
              <tr key={quotation.id} className="hover:bg-[#F8FAFC]/80">
                <td className="px-5 py-4 whitespace-nowrap">
                  <p className="font-mono text-xs font-semibold text-[#0F172A]">
                    {quotation.submissionReference}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {quotation.anonymousLabel}
                  </p>
                </td>
                <td className="max-w-xs px-4 py-4">
                  <p className="font-mono text-[11px] font-semibold text-[#059669]">
                    {quotation.tenderReference}
                  </p>
                  <p className="line-clamp-1 text-xs font-medium text-[#0F172A]">
                    {quotation.tenderTitle}
                  </p>
                </td>
                <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                  {formatDateTime(quotation.submittedAt)}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  {quotation.isSealedPreDeadline ? (
                    <Badge
                      variant="navy"
                      size="sm"
                      icon={<Lock className="h-3 w-3" aria-hidden="true" />}
                    >
                      {quotation.documentStatus}
                    </Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">
                      {quotation.documentStatus}
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <QuotationStatusBadge status={quotation.status} />
                </td>
                <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                  {quotation.verificationStatus}
                </td>
                <td className="px-5 py-4 text-right whitespace-nowrap">
                  <Link to={getBuyerQuotationDetailsRoute(quotation.id)}>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      Inspect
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

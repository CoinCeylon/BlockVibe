import { Eye, Lock } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerVerificationDetailsRoute } from '../../../constants/routes'
import type { QuotationRecord } from '../../../types/quotation'
import type {
  VerificationRequirementRecord,
  VerificationStatus,
} from '../../../types/verification'
import { formatDateTime } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'
import { VerificationStatusBadge } from '../../verification/VerificationStatusBadge'

export interface BuyerVerificationRow {
  quotation: QuotationRecord
  requirements: VerificationRequirementRecord[]
  aggregateStatus: VerificationStatus
  latestUpdatedAt: string
  proofSourceSummary: string
}

export interface SupplierVerificationTableProps {
  rows: BuyerVerificationRow[]
}

export function SupplierVerificationTable({
  rows,
}: SupplierVerificationTableProps) {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Submission Ref</th>
              <th className="px-4 py-3.5">Tender &amp; Supplier</th>
              <th className="px-4 py-3.5">Mandatory Checks</th>
              <th className="px-4 py-3.5">Verification Status</th>
              <th className="px-4 py-3.5">Proof Source</th>
              <th className="px-4 py-3.5">Last Updated</th>
              <th className="px-5 py-3.5 text-right">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {rows.map((row) => {
              const { quotation, requirements } = row
              const isPreDeadline = quotation.isSealedPreDeadline
              const verifiedCount = requirements.filter(
                (r) => r.status === 'Verified',
              ).length

              return (
                <tr key={quotation.id} className="hover:bg-[#F8FAFC]/80">
                  <td className="px-5 py-4 whitespace-nowrap">
                    <p className="font-mono font-semibold text-[#0F172A]">
                      {quotation.submissionReference}
                    </p>
                    {!isPreDeadline && (
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {quotation.quotationReference}
                      </p>
                    )}
                  </td>

                  <td className="max-w-xs px-4 py-4">
                    <p className="font-mono text-[11px] font-semibold text-[#059669]">
                      {quotation.tenderReference}
                    </p>
                    {isPreDeadline ? (
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[#64748B]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>Supplier Sealed (Pre-Deadline)</span>
                      </p>
                    ) : (
                      <p className="line-clamp-1 font-semibold text-[#0F172A]">
                        {quotation.supplierInfo.organizationName}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-[#0F172A]">
                    <span className="font-semibold">
                      {verifiedCount} / {requirements.length}
                    </span>{' '}
                    <span className="text-[#64748B]">requirements verified</span>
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
                      <VerificationStatusBadge status={row.aggregateStatus} />
                    )}
                  </td>

                  <td className="max-w-[200px] px-4 py-4 text-[#64748B]">
                    <span className="line-clamp-1">
                      {isPreDeadline
                        ? 'Withheld until deadline'
                        : row.proofSourceSummary}
                    </span>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-[#64748B]">
                    {formatDateTime(row.latestUpdatedAt)}
                  </td>

                  <td className="px-5 py-4 text-right whitespace-nowrap">
                    <Link to={getBuyerVerificationDetailsRoute(quotation.id)}>
                      <Button
                        variant="outline"
                        size="sm"
                        leftIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        View Details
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

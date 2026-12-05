import { Link } from 'react-router-dom'
import { getBuyerTenderDetailsRoute } from '../../../constants/routes'
import type { Tender } from '../../../types/tender'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Card } from '../../ui'
import { TenderActions } from './TenderActions'
import { TenderStatusBadge } from './TenderStatusBadge'

export interface TenderTableProps {
  tenders: Tender[]
  busyTenderId: string | null
  onPublishDraft: (tender: Tender) => void
  onDuplicate: (tender: Tender) => void
  onRequestDeleteDraft: (tender: Tender) => void
  onRequestCancelTender: (tender: Tender) => void
}

export function TenderTable({
  tenders,
  busyTenderId,
  onPublishDraft,
  onDuplicate,
  onRequestDeleteDraft,
  onRequestCancelTender,
}: TenderTableProps) {
  return (
    <Card variant="default" padding="none" className="hidden overflow-hidden lg:block">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold tracking-wide text-[#64748B] uppercase">
            <tr>
              <th className="px-5 py-3.5">Reference</th>
              <th className="px-4 py-3.5">Tender &amp; Category</th>
              <th className="px-4 py-3.5">Budget</th>
              <th className="px-4 py-3.5">Deadline</th>
              <th className="px-4 py-3.5">Quotes</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-5 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {tenders.map((tender) => (
              <tr key={tender.id} className="hover:bg-[#F8FAFC]/80">
                <td className="px-5 py-4 font-mono text-xs font-semibold whitespace-nowrap text-[#0F172A]">
                  {tender.reference}
                </td>
                <td className="max-w-xs px-4 py-4">
                  <Link
                    to={getBuyerTenderDetailsRoute(tender.id)}
                    className="line-clamp-1 font-semibold text-[#0F172A] hover:text-[#059669] hover:underline"
                  >
                    {tender.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {tender.category} · {tender.department}
                  </p>
                </td>
                <td className="px-4 py-4 text-xs font-semibold whitespace-nowrap text-[#0F172A]">
                  {formatLkr(tender.maxBudget)}
                </td>
                <td className="px-4 py-4 text-xs whitespace-nowrap text-[#64748B]">
                  {formatDateShort(tender.submissionDeadline)}
                </td>
                <td className="px-4 py-4 text-xs font-semibold text-[#0F172A]">
                  {tender.quotationCount ?? 'Pending API'}
                </td>
                <td className="px-4 py-4 whitespace-nowrap">
                  <TenderStatusBadge status={tender.status} />
                </td>
                <td className="px-5 py-4">
                  <div className="flex justify-end">
                    <TenderActions
                      tender={tender}
                      compact
                      isBusy={busyTenderId === tender.id}
                      onPublishDraft={onPublishDraft}
                      onDuplicate={onDuplicate}
                      onRequestDeleteDraft={onRequestDeleteDraft}
                      onRequestCancelTender={onRequestCancelTender}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

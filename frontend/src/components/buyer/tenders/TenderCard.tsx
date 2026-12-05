import { Link } from 'react-router-dom'
import { getBuyerTenderDetailsRoute } from '../../../constants/routes'
import type { Tender } from '../../../types/tender'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Card } from '../../ui'
import { TenderActions } from './TenderActions'
import { TenderStatusBadge } from './TenderStatusBadge'

export interface TenderCardProps {
  tender: Tender
  isBusy: boolean
  onPublishDraft: (tender: Tender) => void
  onDuplicate: (tender: Tender) => void
  onRequestDeleteDraft: (tender: Tender) => void
  onRequestCancelTender: (tender: Tender) => void
}

export function TenderCard({
  tender,
  isBusy,
  onPublishDraft,
  onDuplicate,
  onRequestDeleteDraft,
  onRequestCancelTender,
}: TenderCardProps) {
  return (
    <Card variant="default" padding="md">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="font-mono text-xs font-semibold text-[#059669]">
            {tender.reference}
          </span>
          <Link
            to={getBuyerTenderDetailsRoute(tender.id)}
            className="mt-1 block text-base font-semibold text-[#0F172A] hover:text-[#059669] hover:underline"
          >
            {tender.title}
          </Link>
          <p className="mt-0.5 text-xs text-[#64748B]">
            {tender.category} · {tender.department}
          </p>
        </div>
        <TenderStatusBadge status={tender.status} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
        <div>
          <p className="text-[#64748B]">Max Budget</p>
          <p className="mt-0.5 font-semibold text-[#0F172A]">
            {formatLkr(tender.maxBudget)}
          </p>
        </div>
        <div>
          <p className="text-[#64748B]">Deadline</p>
          <p className="mt-0.5 font-semibold text-[#0F172A]">
            {formatDateShort(tender.submissionDeadline)}
          </p>
        </div>
        <div>
          <p className="text-[#64748B]">Quotations</p>
          <p className="mt-0.5 font-semibold text-[#0F172A]">
            {tender.quotationCount ?? 'Pending API'}
          </p>
        </div>
      </div>

      <div className="mt-4 border-t border-[#E2E8F0] pt-3">
        <TenderActions
          tender={tender}
          isBusy={isBusy}
          onPublishDraft={onPublishDraft}
          onDuplicate={onDuplicate}
          onRequestDeleteDraft={onRequestDeleteDraft}
          onRequestCancelTender={onRequestCancelTender}
        />
      </div>
    </Card>
  )
}

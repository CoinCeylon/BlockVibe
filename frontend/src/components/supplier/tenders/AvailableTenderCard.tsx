import { ArrowRight, Building2, Package, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getSupplierTenderDetailsRoute } from '../../../constants/routes'
import type { Tender } from '../../../types/tender'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'
import { TenderDeadlineBadge } from './TenderDeadlineBadge'

export interface AvailableTenderCardProps {
  tender: Tender
  layout?: 'grid' | 'list'
  existingStatusLabel?: string
}

export function AvailableTenderCard({
  tender,
  layout = 'grid',
  existingStatusLabel,
}: AvailableTenderCardProps) {
  const isList = layout === 'list'

  return (
    <Card
      variant="default"
      padding="md"
      hoverable
      className={
        isList
          ? 'flex flex-col justify-between gap-4 md:flex-row md:items-center'
          : 'flex flex-col justify-between'
      }
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-[#059669]">
            {tender.reference}
          </span>
          <TenderDeadlineBadge deadlineIso={tender.submissionDeadline} />
          <Badge variant="neutral" size="sm">
            {tender.category}
          </Badge>
          {existingStatusLabel && (
            <Badge variant="blue" size="sm">
              Your Quote: {existingStatusLabel}
            </Badge>
          )}
        </div>

        <Link
          to={getSupplierTenderDetailsRoute(tender.id)}
          className="mt-2.5 block text-base font-bold text-[#0F172A] hover:text-[#059669] hover:underline"
        >
          {tender.title}
        </Link>

        <p className="mt-1 flex items-center gap-1.5 text-xs text-[#64748B]">
          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            {tender.organizationName} · {tender.department}
          </span>
        </p>

        <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#64748B]">
          {tender.description}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs sm:grid-cols-3">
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
          <div className="col-span-2 sm:col-span-1">
            <p className="text-[#64748B]">Requested Items</p>
            <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-[#0F172A]">
              <Package className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
              {tender.items.length} line{' '}
              {tender.items.length === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-[#64748B]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#10B981]" aria-hidden="true" />
          <span>
            Min. {tender.eligibilityRequirements.minimumYearsExperience} yrs exp ·{' '}
            {tender.eligibilityRequirements.minimumWarrantyYears} yr warranty ·
            Delivery ≤ {tender.eligibilityRequirements.maxDeliveryDays} days ·{' '}
            {tender.evaluationCriteria.primaryMethod}
          </span>
        </p>
      </div>

      <div
        className={
          isList
            ? 'shrink-0'
            : 'mt-4 flex items-center justify-end border-t border-[#E2E8F0] pt-3.5'
        }
      >
        <Link to={getSupplierTenderDetailsRoute(tender.id)}>
          <Button
            variant="primary"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            View Details
          </Button>
        </Link>
      </div>
    </Card>
  )
}

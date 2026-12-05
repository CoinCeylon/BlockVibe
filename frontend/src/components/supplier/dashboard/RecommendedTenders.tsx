import { ArrowRight, Clock, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierTenderDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import type { ProcurementCategory } from '../../../types/procurement'
import type { Tender } from '../../../types/tender'
import { getDeadlineRemainingInfo } from '../../../utils/quotationCalculations'
import { formatDateShort, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface RecommendedTendersProps {
  tenders: Tender[]
  preferredCategories: ProcurementCategory[]
}

export function RecommendedTenders({
  tenders,
  preferredCategories,
}: RecommendedTendersProps) {
  const recommended = [...tenders]
    .sort((a, b) => {
      const aPreferred = preferredCategories.includes(a.category) ? 0 : 1
      const bPreferred = preferredCategories.includes(b.category) ? 0 : 1
      if (aPreferred !== bPreferred) return aPreferred - bPreferred
      return (
        new Date(a.submissionDeadline).getTime() -
        new Date(b.submissionDeadline).getTime()
      )
    })
    .slice(0, 4)

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CardHeader className="mb-0">
          <CardTitle>Recommended Open Tenders</CardTitle>
          <CardDescription>
            Published tenders matched to your supplier categories
          </CardDescription>
        </CardHeader>
        <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
          <Button
            variant="outline"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Browse All
          </Button>
        </Link>
      </div>

      {recommended.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No open tenders available"
          description="Published tenders from purchasing organizations will appear here automatically."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {recommended.map((tender) => {
            const deadlineInfo = getDeadlineRemainingInfo(
              tender.submissionDeadline,
            )
            return (
              <div
                key={tender.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#059669]">
                      {tender.reference}
                    </span>
                    <Badge
                      variant={deadlineInfo.isClosingSoon ? 'amber' : 'emerald'}
                      size="sm"
                    >
                      {tender.category}
                    </Badge>
                  </div>

                  <h3 className="mt-2 text-sm font-semibold text-[#0F172A]">
                    {tender.title}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {tender.organizationName} · {tender.department}
                  </p>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <dt className="text-[#64748B]">Max Budget</dt>
                      <dd className="font-semibold text-[#0F172A]">
                        {formatLkr(tender.maxBudget)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#64748B]">Deadline</dt>
                      <dd className="font-semibold text-[#0F172A]">
                        {formatDateShort(tender.submissionDeadline)}
                      </dd>
                    </div>
                  </dl>

                  <p className="mt-2.5 text-[11px] text-[#64748B]">
                    Eligibility: Min.{' '}
                    {tender.eligibilityRequirements.minimumYearsExperience} yrs
                    exp · {tender.eligibilityRequirements.minimumWarrantyYears}{' '}
                    yr warranty ·{' '}
                    {tender.eligibilityRequirements.maxDeliveryDays}d delivery
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F172A]">
                    <Clock className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
                    {deadlineInfo.label}
                  </span>
                  <Link to={getSupplierTenderDetailsRoute(tender.id)}>
                    <Button variant="primary" size="sm">
                      View Tender
                    </Button>
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}

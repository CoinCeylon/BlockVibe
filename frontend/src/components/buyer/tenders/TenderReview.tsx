import { CheckCircle2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getBuyerTenderDetailsRoute, ROUTES } from '../../../constants/routes'
import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import type { Tender, TenderFormValues } from '../../../types/tender'
import { formatDateShort, formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { Badge, Button, Card } from '../../ui'

export interface TenderReviewProps {
  values: TenderFormValues
  savedTender: Tender | null
}

export function TenderReview({ values, savedTender }: TenderReviewProps) {
  const { isIntegrationMode } = useIntegrationMode()

  if (savedTender) {
    const isPublished = savedTender.status === 'Open'
    return (
      <div className="space-y-5 py-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>

        <div>
          <Badge variant="emerald" size="md" dot>
            {isIntegrationMode
              ? `Draft Saved (Rev. v${savedTender.ruleVersion ?? 1})`
              : isPublished
                ? 'Tender Published (Demo)'
                : 'Draft Saved (Demo)'}
          </Badge>
          <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
            {savedTender.title}
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            Reference:{' '}
            <span className="font-mono font-semibold text-[#0F172A]">
              {savedTender.reference}
            </span>{' '}
            · Status:{' '}
            <span className="font-semibold text-[#059669]">
              {savedTender.status}
            </span>
          </p>
          {isIntegrationMode && (
            <p className="mt-1 font-mono text-[11px] text-[#64748B]">
              UUID: {savedTender.id}
            </p>
          )}
        </div>

        <p className="mx-auto max-w-md text-xs leading-relaxed text-[#64748B]">
          {isIntegrationMode
            ? 'Persisted cleanly via the backend Tender Management API. Publication and blockchain anchoring remain pending integration.'
            : `Stored in the shared frontend mock procurement store. ${
                isPublished
                  ? 'Published evaluation rules are now locked in this demo workflow.'
                  : 'You can continue editing this draft from My Tenders at any time.'
              }`}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link to={getBuyerTenderDetailsRoute(savedTender.id)}>
            <Button variant="primary" size="md">
              View Tender Details
            </Button>
          </Link>
          <Link to={ROUTES.BUYER_TENDERS}>
            <Button variant="outline" size="md">
              Go to My Tenders
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  const parsedBudget = Number(values.maxBudget) || 0

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Step 6: Review &amp; Publish
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Verify every detail below before saving as a draft or publishing the
          tender.
        </p>
      </div>

      {/* Basic Summary */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Basic Information
        </h3>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[#64748B]">Tender Title</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">{values.title}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Category</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {values.category}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Organization &amp; Department</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {values.organizationName} · {values.department}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Contact</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {values.contactPerson} ({values.contactEmail})
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[#64748B]">Description</p>
            <p className="mt-0.5 leading-relaxed text-[#0F172A]">
              {values.description}
            </p>
          </div>
        </div>
      </Card>

      {/* Requested Items */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Requested Items ({values.items.length})
        </h3>
        <ul className="mt-3 space-y-2.5">
          {values.items.map((item, idx) => (
            <li
              key={item.id}
              className="rounded-lg border border-[#E2E8F0] bg-white p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#0F172A]">
                  {idx + 1}. {item.name}
                </p>
                <Badge variant="neutral" size="sm">
                  {item.quantity} {item.unit}
                </Badge>
              </div>
              <p className="mt-1 text-[#64748B]">{item.technicalSpecifications}</p>
              {item.minimumWarranty && (
                <p className="mt-1 text-[11px] font-medium text-[#059669]">
                  Warranty: {item.minimumWarranty}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {/* Budget, Delivery, Eligibility & Evaluation */}
      <Card variant="muted" padding="md">
        <h3 className="text-xs font-semibold tracking-wider text-[#64748B] uppercase">
          Budget, Timeline, Eligibility &amp; Evaluation
        </h3>
        <div className="mt-3 grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[#64748B]">Maximum Budget</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {formatLkr(parsedBudget)}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Evaluation Method</p>
            <p className="mt-0.5 font-semibold text-[#059669]">
              {values.evaluationCriteria.primaryMethod}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Submission Deadline</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateTime(values.submissionDeadline)}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Expected Delivery Date</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateShort(values.expectedDeliveryDate)} (max{' '}
              {values.eligibilityRequirements.maxDeliveryDays} days)
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Delivery Location</p>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {values.deliveryLocation}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Payment Terms</p>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {values.paymentTerms}
            </p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-[#64748B]">Eligibility Requirements</p>
            <p className="mt-0.5 text-[#0F172A]">
              {values.eligibilityRequirements.verifiedBusinessRegistration
                ? 'Verified Business Registration required · '
                : ''}
              Min. {values.eligibilityRequirements.minimumYearsExperience} yrs
              experience · Min.{' '}
              {values.eligibilityRequirements.minimumWarrantyYears} yrs warranty
            </p>
          </div>
        </div>
      </Card>
    </div>
  )
}

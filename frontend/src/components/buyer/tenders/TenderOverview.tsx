import type { Tender } from '../../../types/tender'
import { formatDateShort, formatDateTime, formatLkr } from '../../../utils/tenderFormatters'
import { Card, CardHeader, CardTitle } from '../../ui'

export interface TenderOverviewProps {
  tender: Tender
}

export function TenderOverview({ tender }: TenderOverviewProps) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Procurement Description &amp; Organization</CardTitle>
        </CardHeader>
        <p className="text-sm leading-relaxed text-[#64748B]">
          {tender.description}
        </p>
        <dl className="mt-5 grid gap-3 border-t border-[#E2E8F0] pt-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Organization</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.organizationName}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Department</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.department}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Contact Person</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.contactPerson}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Contact Email</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.contactEmail}
            </dd>
          </div>
        </dl>
      </Card>

      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Commercial, Delivery &amp; Evaluation Terms</CardTitle>
        </CardHeader>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[#64748B]">Maximum Budget</dt>
            <dd className="mt-0.5 text-sm font-bold text-[#0F172A]">
              {formatLkr(tender.maxBudget)}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Evaluation Rule</dt>
            <dd className="mt-0.5 font-semibold text-[#059669]">
              {tender.evaluationCriteria.primaryMethod}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Published Date</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.publishedAt
                ? formatDateTime(tender.publishedAt)
                : 'Not published (Draft)'}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Submission Deadline</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateTime(tender.submissionDeadline)}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Expected Delivery</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {formatDateShort(tender.expectedDeliveryDate)}
            </dd>
          </div>
          <div>
            <dt className="text-[#64748B]">Max Delivery Duration</dt>
            <dd className="mt-0.5 font-semibold text-[#0F172A]">
              {tender.eligibilityRequirements.maxDeliveryDays} days
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">Delivery Location</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {tender.deliveryLocation}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[#64748B]">Payment Terms</dt>
            <dd className="mt-0.5 font-medium text-[#0F172A]">
              {tender.paymentTerms}
            </dd>
          </div>
          {tender.commercialConditions && (
            <div className="sm:col-span-2">
              <dt className="text-[#64748B]">Commercial Conditions</dt>
              <dd className="mt-0.5 text-[#0F172A]">
                {tender.commercialConditions}
              </dd>
            </div>
          )}
        </dl>
      </Card>
    </div>
  )
}

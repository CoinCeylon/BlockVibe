import { ArrowRight, FileSpreadsheet } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  getSupplierEditQuotationRoute,
  getSupplierQuotationDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import type { QuotationRecord } from '../../../types/quotation'
import { getDeadlineRemainingInfo } from '../../../utils/quotationCalculations'
import { formatQuotationSummaryTotal } from '../../../utils/quotationMappers'
import { formatDateShort } from '../../../utils/tenderFormatters'
import { QuotationStatusBadge } from '../../buyer/quotations/QuotationStatusBadge'
import { Button, Card, CardDescription, CardHeader, CardTitle, EmptyState } from '../../ui'

export interface RecentQuotationsProps {
  quotations: QuotationRecord[]
}

export function RecentQuotations({ quotations }: RecentQuotationsProps) {
  const recent = quotations.slice(0, 5)

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <CardHeader className="mb-0">
          <CardTitle>Quotation Activity &amp; Deadlines</CardTitle>
          <CardDescription>
            Recent submissions, drafts and upcoming tender deadlines
          </CardDescription>
        </CardHeader>
        <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
          <Button
            variant="outline"
            size="sm"
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            My Quotations
          </Button>
        </Link>
      </div>

      {recent.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No quotation activity yet"
          description="Browse open tenders to prepare a draft or submit your first quotation."
        />
      ) : (
        <ul className="space-y-3">
          {recent.map((quotation) => {
            const isIntegrationRecord = Boolean(quotation.isIntegrationRecord)
            const hasDeadline =
              quotation.tenderDeadlineKnown !== false &&
              Boolean(quotation.tenderDeadline)
            const deadline = hasDeadline
              ? getDeadlineRemainingInfo(quotation.tenderDeadline)
              : null
            const targetRoute =
              quotation.status === 'Draft' && !quotation.confirmedBy
                ? getSupplierEditQuotationRoute(quotation.id)
                : getSupplierQuotationDetailsRoute(quotation.id)

            return (
              <li
                key={quotation.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#0F172A]">
                      {quotation.quotationReference}
                    </span>
                    <QuotationStatusBadge
                      status={quotation.status}
                      confirmedBy={quotation.confirmedBy}
                      submittedAt={quotation.submittedAt}
                    />
                  </div>
                  <Link
                    to={targetRoute}
                    className="mt-1 block truncate text-sm font-semibold text-[#0F172A] hover:text-[#059669] hover:underline"
                  >
                    {quotation.tenderTitle}
                  </Link>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {formatQuotationSummaryTotal(quotation)} ·{' '}
                    {hasDeadline && deadline
                      ? `Deadline: ${formatDateShort(quotation.tenderDeadline)} (${deadline.label})`
                      : 'Deadline pending tender link'}
                  </p>
                </div>

                <Link to={targetRoute}>
                  <Button variant="outline" size="sm">
                    {quotation.status === 'Draft' && !quotation.confirmedBy
                      ? isIntegrationRecord
                        ? 'Edit Draft'
                        : 'Continue Draft'
                      : 'View'}
                  </Button>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

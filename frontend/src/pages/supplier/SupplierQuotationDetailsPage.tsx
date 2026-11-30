import { ArrowLeft, Edit3, FileSpreadsheet, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QuotationStatusBadge } from '../../components/buyer/quotations/QuotationStatusBadge'
import { DashboardLayout } from '../../components/layout'
import { QuotationProgressTimeline } from '../../components/supplier/quotations/QuotationProgressTimeline'
import { Badge, Button, Card, CardHeader, CardTitle, EmptyState, Spinner } from '../../components/ui'
import {
  getSupplierEditQuotationRoute,
  getSupplierTenderDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { getSupplierQuotationById } from '../../services/quotationService'
import type { QuotationRecord } from '../../types/quotation'
import { calculateItemSubtotal } from '../../utils/quotationCalculations'
import { formatDateShort, formatDateTime, formatLkr } from '../../utils/tenderFormatters'

export function SupplierQuotationDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)
  const [isLoading, setIsLoading] = useState(Boolean(id && user))

  useEffect(() => {
    if (!id || !user) return
    let active = true
    getSupplierQuotationById(id, user.id)
      .then((result) => {
        if (!active) return
        setQuotation(result.quotation)
        setAccessDenied(result.accessDenied)
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [id, user])

  return (
    <DashboardLayout
      title={
        quotation
          ? `Quotation ${quotation.quotationReference}`
          : 'Quotation Details'
      }
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'My Quotations', href: ROUTES.SUPPLIER_QUOTATIONS },
        { label: quotation?.quotationReference ?? 'Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to My Quotations
            </Button>
          </Link>
          {quotation?.status === 'Draft' && (
            <Link to={getSupplierEditQuotationRoute(quotation.id)}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Edit3 className="h-4 w-4" aria-hidden="true" />}
              >
                Edit Draft
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading quotation details" />
            <p className="text-sm text-[#64748B]">Loading quotation details...</p>
          </div>
        </Card>
      ) : accessDenied ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-8 text-center">
            <ShieldAlert
              className="mb-3 h-10 w-10 text-red-600"
              aria-hidden="true"
            />
            <Badge variant="red" size="md">
              Access Restricted
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
              Cannot Access Another Supplier&apos;s Quotation
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#64748B]">
              In this frontend demonstration workflow, suppliers can view only
              quotations associated with their own account. (Backend access
              control will enforce this server-side in later phases.)
            </p>
            <Link to={ROUTES.SUPPLIER_QUOTATIONS} className="mt-5">
              <Button variant="primary" size="sm">
                Return to My Quotations
              </Button>
            </Link>
          </div>
        </Card>
      ) : !quotation ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Quotation not found"
          description="The requested quotation could not be found for your supplier account."
          action={
            <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
              <Button variant="primary" size="sm">
                Go to My Quotations
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Header summary */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {quotation.quotationReference}
                  </span>
                  <QuotationStatusBadge status={quotation.status} />
                  <Badge variant="amber" size="sm">
                    {quotation.verificationStatus}
                  </Badge>
                </div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  {quotation.tenderTitle}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Tender{' '}
                  <Link
                    to={getSupplierTenderDetailsRoute(quotation.tenderId)}
                    className="font-mono font-semibold text-[#2563EB] hover:underline"
                  >
                    {quotation.tenderReference}
                  </Link>{' '}
                  · {quotation.purchasingOrganization} ·{' '}
                  {quotation.submittedAt
                    ? `Submitted ${formatDateTime(quotation.submittedAt)}`
                    : 'Saved as Draft'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Total Quoted Amount
                </p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {formatLkr(quotation.pricing.totalAmount)}
                </p>
              </div>
            </div>
          </Card>

          <QuotationProgressTimeline progress={quotation.progress} />

          {/* Products & Pricing */}
          <Card variant="default" padding="md">
            <CardHeader>
              <CardTitle>Offered Products &amp; Pricing Breakdown</CardTitle>
            </CardHeader>

            <div className="space-y-3">
              {quotation.items.map((item) => (
                <div
                  key={item.tenderItemId}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {item.offeredProduct} ({item.brand} {item.model})
                    </h3>
                    <span className="font-bold text-[#0F172A]">
                      {formatLkr(calculateItemSubtotal(item))}
                    </span>
                  </div>
                  <p className="mt-1 text-[#64748B]">
                    {item.quantity} {item.unit} × {formatLkr(item.unitPrice)} ·
                    Warranty: {item.warrantyPeriod}
                  </p>
                  <p className="mt-1.5 text-[#0F172A]">
                    Specs: {item.technicalSpecifications}
                  </p>
                </div>
              ))}
            </div>

            <dl className="mt-4 grid gap-2 border-t border-[#E2E8F0] pt-4 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-[#64748B]">Subtotal</dt>
                <dd className="font-semibold text-[#0F172A]">
                  {formatLkr(quotation.pricing.subtotal)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">
                  Tax ({quotation.pricing.taxRatePercent}%)
                </dt>
                <dd className="font-semibold text-[#0F172A]">
                  {formatLkr(quotation.pricing.taxAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Discount</dt>
                <dd className="font-semibold text-[#059669]">
                  - {formatLkr(quotation.pricing.discountAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-[#64748B]">Final Total</dt>
                <dd className="text-sm font-bold text-[#0F172A]">
                  {formatLkr(quotation.pricing.totalAmount)}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Delivery, Documents & Eligibility */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card variant="default" padding="md">
              <CardHeader>
                <CardTitle>Delivery, Warranty &amp; Documents</CardTitle>
              </CardHeader>
              <dl className="grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#64748B]">Delivery Duration</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.deliveryTerms.deliveryDays} days (
                    {formatDateShort(quotation.deliveryTerms.proposedDeliveryDate)})
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Delivery Method</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.deliveryTerms.deliveryMethod}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Warranty Details</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.deliveryTerms.warrantyDetails}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Validity</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.deliveryTerms.validityDays} days
                  </dd>
                </div>
              </dl>

              <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                <p className="text-xs font-semibold text-[#0F172A]">
                  Supporting Document Metadata ({quotation.documents.length})
                </p>
                {quotation.documents.length === 0 ? (
                  <p className="mt-1 text-xs text-[#64748B]">
                    No document attachments recorded.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-[#64748B]">
                    {quotation.documents.map((doc) => (
                      <li key={doc.id}>
                        • <strong className="text-[#0F172A]">{doc.fileName}</strong>{' '}
                        ({doc.category} · {doc.statusLabel})
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>

            <Card variant="default" padding="md">
              <CardHeader>
                <CardTitle>Eligibility Declarations</CardTitle>
              </CardHeader>
              <dl className="grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-[#64748B]">Business Registration</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.eligibilityDeclarations.businessRegistrationNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Declaration Status</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.eligibilityDeclarations.declarationStatus}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Experience / Warranty</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {quotation.eligibilityDeclarations.yearsExperience} yrs ·{' '}
                    {quotation.eligibilityDeclarations.offeredWarrantyYears} yrs
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Verification Status</dt>
                  <dd className="font-semibold text-amber-700">
                    {quotation.verificationStatus}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                Self-declared eligibility fields are not cryptographically
                verified yet. Midnight ZK verification connects in Phase 7.
              </p>
            </Card>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}

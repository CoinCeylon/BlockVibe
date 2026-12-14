import {
  AlertCircle,
  ArrowLeft,
  Edit3,
  FileSpreadsheet,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { QuotationStatusBadge } from '../../components/buyer/quotations/QuotationStatusBadge'
import { DashboardLayout } from '../../components/layout'
import { IntegrationQuotationDocumentsPanel } from '../../components/supplier/quotations/IntegrationQuotationDocumentsPanel'
import { IntegrationQuotationSubmissionPanel } from '../../components/supplier/quotations/IntegrationQuotationSubmissionPanel'
import { QuotationProgressTimeline } from '../../components/supplier/quotations/QuotationProgressTimeline'
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardTitle,
  EmptyState,
  Spinner,
} from '../../components/ui'
import {
  getSupplierEditQuotationRoute,
  getSupplierTenderDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useQuotationDetails } from '../../hooks/useQuotationDetails'
import { tenderAdapter } from '../../services/adapters/tenderAdapter'
import type { Tender } from '../../types/tender'
import { calculateItemSubtotal } from '../../utils/quotationCalculations'
import {
  formatNullableDateOnly,
  formatNullableDeliveryDays,
  formatNullableIsoTimestamp,
  formatNullableMinorLkr,
  formatNullableText,
  formatQuotationSummaryTotal,
} from '../../utils/quotationMappers'
import {
  formatDateShort,
  formatDateTime,
  formatLkr,
} from '../../utils/tenderFormatters'

export function SupplierQuotationDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const {
    quotation,
    isLoading,
    error,
    notFound,
    accessDenied,
    refresh,
  } = useQuotationDetails(id)

  const isIntegrationRecord = Boolean(quotation?.isIntegrationRecord)
  const quotationTenderId = isIntegrationRecord ? quotation?.tenderId : undefined
  const [linkedTender, setLinkedTender] = useState<Tender | null>(null)

  useEffect(() => {
    if (!quotationTenderId) return
    const controller = new AbortController()
    let active = true

    tenderAdapter
      .getTenderById(quotationTenderId, undefined, controller.signal)
      .then((found) => {
        if (!active) return
        setLinkedTender(found)
      })
      .catch(() => {
        if (!active) return
        setLinkedTender(null)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [quotationTenderId])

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
          {quotation?.status === 'Draft' &&
            !quotation.submittedAt &&
            !quotation.confirmedBy && (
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
              Cannot Access This Quotation
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#64748B]">
              {error ??
                'Suppliers can view only quotations belonging to their active supplier organization.'}
            </p>
            <Link to={ROUTES.SUPPLIER_QUOTATIONS} className="mt-5">
              <Button variant="primary" size="sm">
                Return to My Quotations
              </Button>
            </Link>
          </div>
        </Card>
      ) : error && !quotation && !notFound ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-8 text-center">
            <AlertCircle
              className="mb-3 h-10 w-10 text-red-600"
              aria-hidden="true"
            />
            <h2 className="text-lg font-bold text-[#0F172A]">
              Unable to Load Quotation
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#64748B]">{error}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => void refresh()}
                leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              >
                Retry
              </Button>
              <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
                <Button variant="outline" size="sm">
                  Back to My Quotations
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : notFound || !quotation ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Quotation not found"
          description="The requested quotation could not be found or is not accessible to your active supplier organization."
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
          {isIntegrationRecord && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
              <span className="font-semibold">Integration Mode:</span> Loaded from{' '}
              <span className="font-mono">
                GET /api/v1/quotations/{quotation.id}
              </span>
              . Draft quotations for open, anchored tenders can be edited via{' '}
              <span className="font-mono">
                PATCH /api/v1/quotations/{quotation.id}
              </span>
              , support private PDF uploads via{' '}
              <span className="font-mono">
                /api/v1/quotations/{quotation.id}/documents
              </span>
              , support backend-proxied AI extraction, and allow explicit supplier confirmation via{' '}
              <span className="font-mono">
                POST /api/v1/quotations/{quotation.id}/confirm
              </span>
              . Sealed bid submission (
              <span className="font-mono">POST /submit</span> and{' '}
              <span className="font-mono">GET /submission</span>) contract is confirmed and kept disabled by default behind{' '}
              <span className="font-mono">VITE_ENABLE_BID_SUBMISSION=false</span> until the coordinated integration session.
            </div>
          )}

          {/* Header summary */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {quotation.quotationReference}
                  </span>
                  <QuotationStatusBadge
                    status={quotation.status}
                    confirmedBy={quotation.confirmedBy}
                    submittedAt={quotation.submittedAt}
                  />
                  <Badge variant="amber" size="sm">
                    {isIntegrationRecord
                      ? 'Pending Midnight API'
                      : quotation.verificationStatus}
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
                    ? `Submitted ${
                        isIntegrationRecord
                          ? formatNullableIsoTimestamp(
                              quotation.submittedAt,
                              'Not submitted',
                            )
                          : formatDateTime(quotation.submittedAt)
                      }`
                    : isIntegrationRecord
                      ? 'Not submitted'
                      : 'Saved as Draft'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-right">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Total Quoted Amount
                </p>
                <p className="text-lg font-bold text-[#0F172A]">
                  {formatQuotationSummaryTotal(quotation)}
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

            {isIntegrationRecord ? (
              <>
                {!quotation.backendItems || quotation.backendItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-[#64748B]">
                    No quotation items added yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {quotation.backendItems.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[#0F172A]">
                            {item.description ?? `Item #${item.position + 1}`}
                            {item.brand || item.model
                              ? ` (${[item.brand, item.model].filter(Boolean).join(' ')})`
                              : ''}
                          </h3>
                          <span className="font-bold text-[#0F172A]">
                            {formatNullableMinorLkr(
                              item.lineTotalMinor,
                              'Not provided',
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-[#64748B]">
                          Qty:{' '}
                          {item.quantity !== null && item.quantity !== undefined
                            ? item.quantity
                            : 'Not specified'}{' '}
                          · Unit Price:{' '}
                          {formatNullableMinorLkr(
                            item.unitPriceMinor,
                            'Not provided',
                          )}{' '}
                          · Warranty:{' '}
                          {item.warrantyMonths !== null &&
                          item.warrantyMonths !== undefined
                            ? `${item.warrantyMonths} months`
                            : 'Not specified'}
                        </p>
                        <p className="mt-1.5 text-[#0F172A]">
                          Specs:{' '}
                          {Object.keys(item.specifications ?? {}).length > 0
                            ? Object.entries(item.specifications)
                                .map(([key, value]) => `${key}: ${String(value)}`)
                                .join(', ')
                            : 'Not specified'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <dl className="mt-4 grid gap-2 border-t border-[#E2E8F0] pt-4 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[#64748B]">Subtotal</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableMinorLkr(
                        quotation.nullablePricing?.subtotalMinor,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Tax</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableMinorLkr(
                        quotation.nullablePricing?.taxMinor,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Discount</dt>
                    <dd className="font-semibold text-[#059669]">
                      {quotation.nullablePricing?.discountMinor !== null &&
                      quotation.nullablePricing?.discountMinor !== undefined
                        ? `- ${formatNullableMinorLkr(
                            quotation.nullablePricing.discountMinor,
                          )}`
                        : 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Final Total</dt>
                    <dd className="text-sm font-bold text-[#0F172A]">
                      {formatNullableMinorLkr(
                        quotation.nullablePricing?.totalPriceMinor,
                      )}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <>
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
              </>
            )}
          </Card>

          {/* Delivery, Documents & Eligibility / Integration Metadata */}
          {isIntegrationRecord ? (
            <>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card variant="default" padding="md">
                <CardHeader>
                  <CardTitle>Commercial Terms &amp; Draft Metadata</CardTitle>
                </CardHeader>
                <dl className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Delivery Duration</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDeliveryDays(quotation.nullableDeliveryDays)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Payment Terms</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableText(
                        quotation.nullablePaymentTerms,
                        'Not specified',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Quotation Date</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDateOnly(
                        quotation.quotationDate,
                        'Not set',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Valid Until</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableDateOnly(quotation.validUntil, 'Not set')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Submission Sequence</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {quotation.submissionSequence !== null &&
                      quotation.submissionSequence !== undefined
                        ? String(quotation.submissionSequence)
                        : 'Not assigned'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Schema Version</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      v{quotation.schemaVersion ?? 1}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-[#E2E8F0] pt-3">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Supporting Documents &amp; AI Extraction
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Private PDF documents and backend-proxied AI extraction history are managed in the section below. Supplier confirmation and final submission await future backend integration stages.
                  </p>
                </div>
              </Card>

              <Card variant="default" padding="md">
                <CardHeader>
                  <CardTitle>Audit Timestamps &amp; Organization Scope</CardTitle>
                </CardHeader>
                <dl className="grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-[#64748B]">Supplier Organization ID</dt>
                    <dd className="font-mono font-semibold text-[#0F172A] break-all">
                      {formatNullableText(
                        quotation.supplierOrganizationId,
                        'Active supplier organization',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Created</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableIsoTimestamp(
                        quotation.createdAt,
                        'Not recorded',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Last Updated</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableIsoTimestamp(
                        quotation.updatedAt,
                        'Not recorded',
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Submitted At</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {formatNullableIsoTimestamp(
                        quotation.submittedAt,
                        'Not submitted',
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Sealed quotation submission (confirmed contract gated by <span className="font-mono">VITE_ENABLE_BID_SUBMISSION=false</span>) and Midnight ZK proof verification await the coordinated integration session.
                </p>
              </Card>
            </div>

            <IntegrationQuotationDocumentsPanel
              quotation={quotation}
              linkedTender={linkedTender}
              onRevisionUpdated={() => {
                void refresh({ silent: true })
              }}
              onQuotationRefreshedAfterConflict={() => {
                void refresh({ silent: true })
              }}
              onConfirmed={() => {
                void refresh({ silent: true })
              }}
            />

            <IntegrationQuotationSubmissionPanel
              quotation={quotation}
              linkedTender={linkedTender}
              onAccepted={() => {
                void refresh({ silent: true })
              }}
              onAfterStatusRefresh={() => {
                void refresh({ silent: true })
              }}
            />
            </>
          ) : (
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
          )}
        </div>
      )}
    </DashboardLayout>
  )
}

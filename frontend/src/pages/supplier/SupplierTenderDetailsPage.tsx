import { ArrowLeft, FolderKanban, Lock, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { SupplierTenderOverview } from '../../components/supplier/tenders/SupplierTenderOverview'
import { SupplierTenderRequirements } from '../../components/supplier/tenders/SupplierTenderRequirements'
import { TenderDeadlineBadge } from '../../components/supplier/tenders/TenderDeadlineBadge'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getSupplierEditQuotationRoute,
  getSupplierQuotationDetailsRoute,
  getSupplierSubmitQuotationRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenderDetails } from '../../hooks/useTenderDetails'
import { quotationAdapter } from '../../services/adapters/quotationAdapter'
import type { QuotationRecord } from '../../types/quotation'
import { cn } from '../../utils/cn'
import { getDeadlineRemainingInfo } from '../../utils/quotationCalculations'
import { isTenderEligibleForQuotationDraft } from '../../utils/quotationMappers'

type SupplierTenderTab =
  | 'overview'
  | 'requirements'
  | 'eligibility'
  | 'evaluation'
  | 'documents'

const TABS: Array<{ id: SupplierTenderTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'requirements', label: 'Product Requirements' },
  { id: 'eligibility', label: 'Eligibility' },
  { id: 'evaluation', label: 'Evaluation Rules' },
  { id: 'documents', label: 'Documents' },
]

export function SupplierTenderDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const { tender, isLoading, error } = useTenderDetails(id)
  const [existingQuotation, setExistingQuotation] =
    useState<QuotationRecord | null>(null)
  const [activeTab, setActiveTab] = useState<SupplierTenderTab>('overview')

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  useEffect(() => {
    if (!id || !user) return
    if (isIntegrationMode && (activeRole !== 'supplier' || !activeOrgId)) return

    const controller = new AbortController()
    let active = true
    quotationAdapter
      .listSupplierQuotationsPage(
        { limit: 100, offset: 0 },
        { supplierId: user.id, role: activeRole },
        controller.signal,
      )
      .then((page) => {
        if (!active) return
        const match =
          page.items.find(
            (q) =>
              q.tenderId === id &&
              q.status !== 'Withdrawn' &&
              q.status !== 'Cancelled',
          ) ?? null
        setExistingQuotation(match)
      })
      .catch(() => {
        if (!active) return
        setExistingQuotation(null)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [activeOrgId, activeRole, id, isIntegrationMode, user])

  const deadlineInfo = tender
    ? getDeadlineRemainingInfo(tender.submissionDeadline)
    : null
  const draftEligibility = isTenderEligibleForQuotationDraft(tender)
  const isUnavailable = isIntegrationMode
    ? !draftEligibility.eligible
    : !tender || tender.status !== 'Open' || Boolean(deadlineInfo?.isExpired)
  const hasDraft = existingQuotation?.status === 'Draft'
  const hasActiveSubmission =
    Boolean(existingQuotation) && existingQuotation?.status !== 'Draft'

  return (
    <DashboardLayout
      title={tender ? tender.title : 'Tender Details'}
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Browse Tenders', href: ROUTES.SUPPLIER_BROWSE_TENDERS },
        { label: tender?.reference ?? 'Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Browse
            </Button>
          </Link>

          {tender && hasDraft && existingQuotation && (
            <Link
              to={
                isIntegrationMode
                  ? getSupplierQuotationDetailsRoute(existingQuotation.id)
                  : getSupplierEditQuotationRoute(existingQuotation.id)
              }
            >
              <Button variant="primary" size="sm">
                {isIntegrationMode
                  ? `View Draft (${existingQuotation.quotationReference})`
                  : `Resume Existing Draft (${existingQuotation.quotationReference})`}
              </Button>
            </Link>
          )}

          {tender && !hasDraft && !hasActiveSubmission && (
            <Link
              to={getSupplierSubmitQuotationRoute(tender.id)}
              className={isUnavailable ? 'pointer-events-none' : undefined}
            >
              <Button
                variant="primary"
                size="sm"
                disabled={isUnavailable}
                leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
              >
                Submit Quotation
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading tender details" />
            <p className="text-sm text-[#64748B]">Loading tender details...</p>
          </div>
        </Card>
      ) : !tender || tender.status === 'Draft' ? (
        <EmptyState
          icon={FolderKanban}
          title="Tender not available"
          description={
            error ||
            'This tender is either unavailable or has not been published for supplier submissions.'
          }
          action={
            <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
              <Button variant="primary" size="sm">
                Browse Open Tenders
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Header Card */}
          <Card variant="default" padding="md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-[#059669]">
                    {tender.reference}
                  </span>
                  <TenderDeadlineBadge deadlineIso={tender.submissionDeadline} />
                  <Badge variant="neutral" size="sm">
                    {tender.category}
                  </Badge>
                </div>
                <h2 className="text-xl font-bold text-[#0F172A]">
                  {tender.title}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {tender.organizationName} · {tender.department}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasActiveSubmission && existingQuotation ? (
                  <Link
                    to={getSupplierQuotationDetailsRoute(existingQuotation.id)}
                  >
                    <Button variant="secondary" size="sm">
                      View Your Submission ({existingQuotation.quotationReference})
                    </Button>
                  </Link>
                ) : hasDraft && existingQuotation ? (
                  <Link
                    to={
                      isIntegrationMode
                        ? getSupplierQuotationDetailsRoute(existingQuotation.id)
                        : getSupplierEditQuotationRoute(existingQuotation.id)
                    }
                  >
                    <Button variant="primary" size="sm">
                      {isIntegrationMode
                        ? `View Draft (${existingQuotation.quotationReference})`
                        : `Continue Draft (${existingQuotation.quotationReference})`}
                    </Button>
                  </Link>
                ) : (
                  <Link
                    to={getSupplierSubmitQuotationRoute(tender.id)}
                    className={isUnavailable ? 'pointer-events-none' : undefined}
                  >
                    <Button
                      variant="primary"
                      size="md"
                      disabled={isUnavailable}
                      leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                    >
                      Submit Quotation
                    </Button>
                  </Link>
                )}
              </div>
            </div>

            {/* Frontend submission restriction notice */}
            {(isUnavailable || hasActiveSubmission) && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {isIntegrationMode
                    ? draftEligibility.reason ??
                      'Quotation draft creation requires an Open tender with an anchored rule commitment.'
                    : hasActiveSubmission
                      ? 'You already have an active submitted quotation for this tender. Duplicate active submissions are disabled in this frontend demo workflow (server-side enforcement will be added in backend phases).'
                      : `Quotation submission is disabled because this tender is ${tender.status}${deadlineInfo?.isExpired ? ' or the submission deadline has passed' : ''}.`}
                </span>
              </div>
            )}
          </Card>

          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Supplier tender sections"
            className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3"
          >
            {TABS.map((tab) => {
              const isSelected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isSelected}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors',
                    isSelected
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]',
                  )}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          {activeTab === 'overview' && (
            <SupplierTenderOverview tender={tender} />
          )}
          {activeTab !== 'overview' && (
            <SupplierTenderRequirements tender={tender} section={activeTab} />
          )}
        </div>
      )}
    </DashboardLayout>
  )
}

import { AlertCircle, ArrowLeft, FilePlus2, FolderKanban, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { QuotationForm } from '../../components/supplier/quotations/QuotationForm'
import { Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getSupplierEditQuotationRoute,
  getSupplierQuotationDetailsRoute,
  getSupplierTenderDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import {
  createInitialQuotationFormValues,
  quotationRecordToFormValues,
} from '../../hooks/useQuotationForm'
import { quotationAdapter } from '../../services/adapters/quotationAdapter'
import { tenderAdapter } from '../../services/adapters/tenderAdapter'
import { isAppApiError } from '../../services/api/apiErrors'
import { getSupplierProfile } from '../../services/supplierService'
import type { QuotationRecord } from '../../types/quotation'
import type { SupplierProfile } from '../../types/supplier'
import type { Tender } from '../../types/tender'
import { extractAuthErrorMessage } from '../../utils/authErrors'
import { getDeadlineRemainingInfo } from '../../utils/quotationCalculations'
import { isTenderEligibleForQuotationDraft } from '../../utils/quotationMappers'
import { formatDateTime } from '../../utils/tenderFormatters'

export function SubmitQuotationPage() {
  const { id } = useParams<{ id: string }>()
  const { user, activeOrganization } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const navigate = useNavigate()

  const activeRole = activeOrganization?.role ?? user?.role ?? null
  const activeOrgId =
    activeOrganization?.organizationId ?? user?.organizationId ?? null

  const [tender, setTender] = useState<Tender | null>(null)
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [existingQuotation, setExistingQuotation] =
    useState<QuotationRecord | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(id && user))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [conflictDuplicate, setConflictDuplicate] = useState(false)
  const [isCreatingDraft, setIsCreatingDraft] = useState(false)

  useEffect(() => {
    if (!id || !user) return
    const controller = new AbortController()
    let active = true

    const load = async () => {
      if (isIntegrationMode) {
        const canFetchQuotes =
          activeRole === 'supplier' && Boolean(activeOrgId)
        const [foundTender, page] = await Promise.all([
          tenderAdapter.getTenderById(id, activeOrganization?.organizationName),
          canFetchQuotes
            ? quotationAdapter.listSupplierQuotationsPage(
                { limit: 100, offset: 0 },
                { supplierId: user.id, role: activeRole },
                controller.signal,
              )
            : Promise.resolve({
                items: [] as QuotationRecord[],
                limit: 100,
                offset: 0,
                hasMore: false,
              }),
        ])
        return {
          foundTender,
          supplierProfile: null as SupplierProfile | null,
          myQuotes: page.items,
        }
      }

      const [foundTender, supplierProfile, page] = await Promise.all([
        tenderAdapter.getTenderById(id),
        getSupplierProfile(user),
        quotationAdapter.listSupplierQuotationsPage(
          { limit: 100, offset: 0 },
          { supplierId: user.id, role: activeRole },
          controller.signal,
        ),
      ])
      return { foundTender, supplierProfile, myQuotes: page.items }
    }

    load()
      .then(({ foundTender, supplierProfile, myQuotes }) => {
        if (!active) return
        setTender(foundTender)
        setProfile(supplierProfile)
        setExistingQuotation(
          myQuotes.find(
            (q) =>
              q.tenderId === id &&
              q.status !== 'Withdrawn' &&
              q.status !== 'Cancelled',
          ) ?? null,
        )
        setLoadError(null)
      })
      .catch((err: unknown) => {
        if (!active || controller.signal.aborted) return
        setLoadError(
          extractAuthErrorMessage(
            err,
            'Unable to prepare quotation workflow for this tender.',
          ),
        )
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [
    activeOrgId,
    activeOrganization?.organizationName,
    activeRole,
    id,
    isIntegrationMode,
    user,
  ])

  const deadlineInfo = tender
    ? getDeadlineRemainingInfo(tender.submissionDeadline)
    : null
  const draftEligibility = isTenderEligibleForQuotationDraft(tender)
  const isClosedOrExpired = isIntegrationMode
    ? !draftEligibility.eligible
    : !tender || tender.status !== 'Open' || Boolean(deadlineInfo?.isExpired)
  const hasActiveSubmission =
    Boolean(existingQuotation) && existingQuotation?.status !== 'Draft'

  const handleCreateIntegrationDraft = async () => {
    if (!tender || !user || isCreatingDraft || !draftEligibility.eligible) {
      return
    }
    setIsCreatingDraft(true)
    setCreateError(null)
    setConflictDuplicate(false)

    try {
      const created = await quotationAdapter.createQuotationDraft(
        tender.id,
        activeRole,
        tender,
      )
      navigate(getSupplierQuotationDetailsRoute(created.id))
    } catch (err) {
      if (isAppApiError(err) && err.details.statusCode === 409) {
        setConflictDuplicate(true)
      }
      setCreateError(
        extractAuthErrorMessage(
          err,
          'Unable to initialize quotation draft.',
        ),
      )
    } finally {
      setIsCreatingDraft(false)
    }
  }

  return (
    <DashboardLayout
      title={
        tender
          ? `Submit Quotation · ${tender.reference}`
          : 'Submit Quotation'
      }
      subtitle={
        tender
          ? tender.title
          : 'Prepare a confidential quotation submission.'
      }
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Browse Tenders', href: ROUTES.SUPPLIER_BROWSE_TENDERS },
        { label: tender?.reference ?? 'Submit Quotation' },
      ]}
      actions={
        tender && (
          <Link to={getSupplierTenderDetailsRoute(tender.id)}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Tender
            </Button>
          </Link>
        )
      }
    >
      {isLoading || !user ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Preparing quotation form" />
            <p className="text-sm text-[#64748B]">
              Loading tender details and supplier quotation eligibility...
            </p>
          </div>
        </Card>
      ) : loadError ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-8 text-center">
            <AlertCircle
              className="mb-3 h-9 w-9 text-red-600"
              aria-hidden="true"
            />
            <h2 className="text-lg font-bold text-[#0F172A]">
              Unable to Load Tender Quotation Workflow
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#64748B]">{loadError}</p>
            <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS} className="mt-5">
              <Button variant="primary" size="sm">
                Browse Open Tenders
              </Button>
            </Link>
          </div>
        </Card>
      ) : !tender || (!isIntegrationMode && tender.status === 'Draft') ? (
        <EmptyState
          icon={FolderKanban}
          title="Tender not available"
          description="This tender could not be found or is not open for supplier quotations."
          action={
            <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
              <Button variant="primary" size="sm">
                Browse Open Tenders
              </Button>
            </Link>
          }
        />
      ) : isClosedOrExpired ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <Lock className="mb-3 h-8 w-8 text-amber-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0F172A]">
              {isIntegrationMode
                ? 'Live Quotation Draft Creation Unavailable'
                : 'Quotation Submissions Closed'}
            </h2>
            <p className="mt-1.5 max-w-lg text-sm text-[#64748B]">
              {isIntegrationMode
                ? draftEligibility.reason ??
                  'Only published Open tenders with a verified rule commitment and future deadline accept new quotation drafts.'
                : `Tender ${tender.reference} is ${tender.status} or its submission deadline has passed.`}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Button variant="primary" size="sm" disabled>
                Create Quotation Draft (Unavailable)
              </Button>
              <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
                <Button variant="outline" size="sm">
                  Browse Open Tenders
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : hasActiveSubmission && existingQuotation ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <Lock className="mb-3 h-8 w-8 text-amber-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0F172A]">
              Active Submission Already Exists
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
              You have already created quotation{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {existingQuotation.quotationReference}
              </span>{' '}
              for this tender.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to={getSupplierQuotationDetailsRoute(existingQuotation.id)}>
                <Button variant="primary" size="sm">
                  View My Quotation
                </Button>
              </Link>
              <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
                <Button variant="outline" size="sm">
                  Go to My Quotations
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : isIntegrationMode ? (
        existingQuotation?.status === 'Draft' ? (
          <Card variant="default" padding="lg">
            <div className="flex flex-col items-center py-6 text-center">
              <FilePlus2
                className="mb-3 h-8 w-8 text-[#059669]"
                aria-hidden="true"
              />
              <h2 className="text-lg font-bold text-[#0F172A]">
                Quotation Draft Already Initialized
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
                Your organization already holds draft{' '}
                <span className="font-mono font-semibold text-[#0F172A]">
                  {existingQuotation.quotationReference}
                </span>{' '}
                for tender {tender.reference}.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                {!existingQuotation.confirmedBy && (
                  <Link to={getSupplierEditQuotationRoute(existingQuotation.id)}>
                    <Button variant="primary" size="sm">
                      Edit Quotation Draft
                    </Button>
                  </Link>
                )}
                <Link to={getSupplierQuotationDetailsRoute(existingQuotation.id)}>
                  <Button
                    variant={existingQuotation.confirmedBy ? 'primary' : 'secondary'}
                    size="sm"
                  >
                    View Quotation Details
                  </Button>
                </Link>
                <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
                  <Button variant="outline" size="sm">
                    Go to My Quotations
                  </Button>
                </Link>
              </div>
            </div>
          </Card>
        ) : (
          <Card variant="default" padding="lg">
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Initialize Supplier Quotation Draft
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Creates an initial backend draft record via{' '}
                  <span className="font-mono">POST /api/v1/quotations</span> for{' '}
                  <strong className="text-[#0F172A]">{tender.reference}</strong> (
                  {tender.title}).
                </p>
              </div>

              <dl className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-[#64748B]">Tender Status</dt>
                  <dd className="font-semibold text-[#0F172A]">{tender.status}</dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Submission Deadline</dt>
                  <dd className="font-semibold text-[#0F172A]">
                    {formatDateTime(tender.submissionDeadline)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#64748B]">Rule Commitment</dt>
                  <dd className="font-mono font-semibold text-[#059669] truncate">
                    {tender.ruleCommitment}
                  </dd>
                </div>
              </dl>

              {createError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700"
                >
                  <span>{createError}</span>
                  {conflictDuplicate && (
                    <Link
                      to={ROUTES.SUPPLIER_QUOTATIONS}
                      className="font-semibold underline"
                    >
                      Open My Quotations
                    </Link>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link to={getSupplierTenderDetailsRoute(tender.id)}>
                  <Button variant="outline" size="md">
                    Cancel
                  </Button>
                </Link>
                <Button
                  variant="primary"
                  size="md"
                  isLoading={isCreatingDraft}
                  disabled={isCreatingDraft}
                  onClick={() => void handleCreateIntegrationDraft()}
                  leftIcon={<FilePlus2 className="h-4 w-4" aria-hidden="true" />}
                >
                  Create Quotation Draft
                </Button>
              </div>
            </div>
          </Card>
        )
      ) : existingQuotation?.status === 'Draft' ? (
        <div className="space-y-4">
          <Card variant="muted" padding="sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B]">
                Resuming your saved draft{' '}
                <strong className="font-mono text-[#0F172A]">
                  {existingQuotation.quotationReference}
                </strong>
                .
              </span>
              <Link to={getSupplierEditQuotationRoute(existingQuotation.id)}>
                <Button variant="ghost" size="sm">
                  Open in Draft Editor
                </Button>
              </Link>
            </div>
          </Card>

          <QuotationForm
            tender={tender}
            user={user}
            initialValues={quotationRecordToFormValues(existingQuotation)}
            existingDraftId={existingQuotation.id}
            onCancel={() => navigate(getSupplierTenderDetailsRoute(tender.id))}
          />
        </div>
      ) : (
        <QuotationForm
          tender={tender}
          user={user}
          initialValues={createInitialQuotationFormValues(
            tender,
            user,
            profile,
          )}
          onCancel={() => navigate(getSupplierTenderDetailsRoute(tender.id))}
        />
      )}
    </DashboardLayout>
  )
}

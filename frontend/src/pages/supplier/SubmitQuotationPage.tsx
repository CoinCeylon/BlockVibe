import { ArrowLeft, FolderKanban, Lock } from 'lucide-react'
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
import {
  createInitialQuotationFormValues,
  quotationRecordToFormValues,
} from '../../hooks/useQuotationForm'
import { getSupplierQuotations } from '../../services/quotationService'
import { getSupplierProfile } from '../../services/supplierService'
import { getTenderById } from '../../services/tenderService'
import type { QuotationRecord } from '../../types/quotation'
import type { SupplierProfile } from '../../types/supplier'
import type { Tender } from '../../types/tender'
import { getDeadlineRemainingInfo } from '../../utils/quotationCalculations'

export function SubmitQuotationPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [tender, setTender] = useState<Tender | null>(null)
  const [profile, setProfile] = useState<SupplierProfile | null>(null)
  const [existingQuotation, setExistingQuotation] =
    useState<QuotationRecord | null>(null)
  const [isLoading, setIsLoading] = useState(Boolean(id && user))

  useEffect(() => {
    if (!id || !user) return
    let active = true
    Promise.all([
      getTenderById(id),
      getSupplierProfile(user),
      getSupplierQuotations(user.id),
    ])
      .then(([foundTender, supplierProfile, myQuotes]) => {
        if (!active) return
        setTender(foundTender)
        setProfile(supplierProfile)
        setExistingQuotation(
          myQuotes.find(
            (q) => q.tenderId === id && q.status !== 'Withdrawn',
          ) ?? null,
        )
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

  const deadlineInfo = tender
    ? getDeadlineRemainingInfo(tender.submissionDeadline)
    : null
  const isClosedOrExpired =
    !tender || tender.status !== 'Open' || Boolean(deadlineInfo?.isExpired)
  const hasActiveSubmission =
    Boolean(existingQuotation) && existingQuotation?.status !== 'Draft'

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
              Loading tender requirements and supplier profile...
            </p>
          </div>
        </Card>
      ) : !tender || tender.status === 'Draft' ? (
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
              Quotation Submissions Closed
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
              Tender {tender.reference} is {tender.status} or its submission
              deadline has passed.
            </p>
            <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS} className="mt-5">
              <Button variant="primary" size="sm">
                Browse Open Tenders
              </Button>
            </Link>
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
              You have already submitted quotation{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {existingQuotation.quotationReference}
              </span>{' '}
              for this tender.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to={getSupplierQuotationDetailsRoute(existingQuotation.id)}>
                <Button variant="primary" size="sm">
                  View My Submission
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

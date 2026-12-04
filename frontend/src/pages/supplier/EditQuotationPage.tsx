import { ArrowLeft, FileSpreadsheet, Lock, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { QuotationForm } from '../../components/supplier/quotations/QuotationForm'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import {
  getSupplierQuotationDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { quotationRecordToFormValues } from '../../hooks/useQuotationForm'
import { getSupplierQuotationById } from '../../services/quotationService'
import { getTenderById } from '../../services/tenderService'
import type { QuotationRecord } from '../../types/quotation'
import type { Tender } from '../../types/tender'

export function EditQuotationPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const navigate = useNavigate()

  const [quotation, setQuotation] = useState<QuotationRecord | null>(null)
  const [tender, setTender] = useState<Tender | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)
  const [isLoading, setIsLoading] = useState(
    Boolean(id && user) && !isIntegrationMode,
  )

  useEffect(() => {
    if (!id || !user || isIntegrationMode) return
    let active = true
    getSupplierQuotationById(id, user.id)
      .then(async (result) => {
        if (!active) return
        setAccessDenied(result.accessDenied)
        setQuotation(result.quotation)
        if (result.quotation) {
          const linkedTender = await getTenderById(result.quotation.tenderId)
          if (active) {
            setTender(linkedTender)
          }
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [id, isIntegrationMode, user])

  if (isIntegrationMode) {
    return (
      <DashboardLayout
        title="Edit Quotation Draft"
        breadcrumbs={[
          { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
          { label: 'My Quotations', href: ROUTES.SUPPLIER_QUOTATIONS },
          { label: 'Edit Draft' },
        ]}
        actions={
          <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to My Quotations
            </Button>
          </Link>
        }
      >
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-8 text-center">
            <Lock className="mb-3 h-10 w-10 text-amber-600" aria-hidden="true" />
            <Badge variant="amber" size="md">
              Pending Future Integration Stage
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
              Draft Editing Is Not Enabled Yet in Integration Mode
            </h2>
            <p className="mt-2 max-w-lg text-sm text-[#64748B]">
              In Integration Stage 4, the backend supports initializing quotation drafts, listing drafts, and viewing draft details. Item editing, PDF upload, AI extraction, cancellation, and final submission await subsequent backend integration stages.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {id && (
                <Link to={getSupplierQuotationDetailsRoute(id)}>
                  <Button variant="primary" size="sm">
                    View Quotation Details
                  </Button>
                </Link>
              )}
              <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
                <Button variant="outline" size="sm">
                  Go to My Quotations
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </DashboardLayout>
    )
  }

  return (
    <DashboardLayout
      title={
        quotation
          ? `Edit Draft · ${quotation.quotationReference}`
          : 'Edit Quotation Draft'
      }
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'My Quotations', href: ROUTES.SUPPLIER_QUOTATIONS },
        { label: quotation?.quotationReference ?? 'Edit Draft' },
      ]}
      actions={
        <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          >
            Back to My Quotations
          </Button>
        </Link>
      }
    >
      {isLoading || !user ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading quotation draft" />
            <p className="text-sm text-[#64748B]">Loading draft details...</p>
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
              Cannot Edit Another Supplier&apos;s Quotation
            </h2>
            <Link to={ROUTES.SUPPLIER_QUOTATIONS} className="mt-5">
              <Button variant="primary" size="sm">
                Return to My Quotations
              </Button>
            </Link>
          </div>
        </Card>
      ) : !quotation || !tender ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="Quotation draft not found"
          description="The requested quotation draft could not be found."
          action={
            <Link to={ROUTES.SUPPLIER_QUOTATIONS}>
              <Button variant="primary" size="sm">
                Return to My Quotations
              </Button>
            </Link>
          }
        />
      ) : quotation.status !== 'Draft' ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <Lock className="mb-3 h-8 w-8 text-amber-600" aria-hidden="true" />
            <Badge variant="amber" size="md">
              Editing Locked ({quotation.status})
            </Badge>
            <h2 className="mt-3 text-lg font-bold text-[#0F172A]">
              Submitted Quotations Cannot Be Edited
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-[#64748B]">
              Quotation{' '}
              <span className="font-mono font-semibold">
                {quotation.quotationReference}
              </span>{' '}
              has already been submitted in this demo workflow.
            </p>
            <Link
              to={getSupplierQuotationDetailsRoute(quotation.id)}
              className="mt-5"
            >
              <Button variant="primary" size="sm">
                View Quotation Details
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <QuotationForm
          tender={tender}
          user={user}
          initialValues={quotationRecordToFormValues(quotation)}
          existingDraftId={quotation.id}
          onCancel={() =>
            navigate(getSupplierQuotationDetailsRoute(quotation.id))
          }
        />
      )}
    </DashboardLayout>
  )
}

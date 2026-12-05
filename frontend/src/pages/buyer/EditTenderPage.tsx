import { ArrowLeft, FolderKanban, Lock } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TenderForm } from '../../components/buyer/tenders/TenderForm'
import { DashboardLayout } from '../../components/layout'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { getBuyerTenderDetailsRoute, ROUTES } from '../../constants/routes'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useTenderDetails } from '../../hooks/useTenderDetails'
import { tenderToFormValues } from '../../hooks/useTenderForm'

export function EditTenderPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { isIntegrationMode } = useIntegrationMode()
  const { tender, isLoading, error } = useTenderDetails(id)

  const isLocked =
    Boolean(tender) &&
    (tender!.status !== 'Draft' || Boolean(tender!.ruleCommitment))

  return (
    <DashboardLayout
      title={tender ? `Edit Draft · ${tender.reference}` : 'Edit Tender'}
      subtitle="Uncommitted draft tenders can be updated before publication."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'My Tenders', href: ROUTES.BUYER_TENDERS },
        { label: tender?.reference ?? 'Edit' },
      ]}
      actions={
        <Link to={ROUTES.BUYER_TENDERS}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          >
            Back to My Tenders
          </Button>
        </Link>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading draft tender" />
            <p className="text-sm text-[#64748B]">Loading tender record...</p>
          </div>
        </Card>
      ) : !tender ? (
        <EmptyState
          icon={FolderKanban}
          title="Tender not found"
          description={
            error ||
            (isIntegrationMode
              ? 'The requested tender could not be found or is inaccessible for this organization.'
              : 'The requested tender could not be found in the mock store.')
          }
          action={
            <Link to={ROUTES.BUYER_TENDERS}>
              <Button variant="primary" size="sm">
                Return to My Tenders
              </Button>
            </Link>
          }
        />
      ) : isLocked ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center py-6 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <Badge variant="amber" size="md">
              Editing Restricted ({tender.status})
            </Badge>
            <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
              Only Uncommitted Draft Tenders Can Be Edited
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#64748B]">
              Tender{' '}
              <span className="font-mono font-semibold">{tender.reference}</span>{' '}
              is currently in{' '}
              <span className="font-semibold">{tender.status}</span> status
              {tender.ruleCommitment ? ' with a committed rule hash' : ''}.
              Editing is prohibited once published, committed, or cancelled.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link to={getBuyerTenderDetailsRoute(tender.id)}>
                <Button variant="primary" size="sm">
                  View Tender Details
                </Button>
              </Link>
              <Link to={ROUTES.BUYER_TENDERS}>
                <Button variant="outline" size="sm">
                  Return to My Tenders
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <TenderForm
          initialValues={tenderToFormValues(tender)}
          editingTenderId={tender.id}
          baselineTender={tender}
          onCancel={() => navigate(getBuyerTenderDetailsRoute(tender.id))}
        />
      )}
    </DashboardLayout>
  )
}

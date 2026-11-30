import { ArrowLeft } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { TenderForm } from '../../components/buyer/tenders/TenderForm'
import { DashboardLayout } from '../../components/layout'
import { Button } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { createDefaultTenderFormValues } from '../../hooks/useTenderForm'

export function CreateTenderPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const initialValues = createDefaultTenderFormValues(
    user?.organizationName ?? 'Demo University',
    user?.fullName ?? 'Nadia Perera',
    user?.email ?? 'buyer@fairtender.demo',
  )

  return (
    <DashboardLayout
      title="Create Tender"
      subtitle="Define procurement scope, technical line items, LKR budget, eligibility rules and evaluation criteria."
      breadcrumbs={[
        { label: 'Buyer Portal', href: ROUTES.BUYER_DASHBOARD },
        { label: 'My Tenders', href: ROUTES.BUYER_TENDERS },
        { label: 'Create Tender' },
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
      <TenderForm
        initialValues={initialValues}
        onCancel={() => navigate(ROUTES.BUYER_TENDERS)}
      />
    </DashboardLayout>
  )
}

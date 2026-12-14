import { ArrowLeft, Award, ShieldAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { ContractDetails } from '../../components/supplier/contracts/ContractDetails'
import { Badge, Button, Card, EmptyState, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { contractAdapter } from '../../services/adapters/contractAdapter'
import type { AwardedContractRecord } from '../../types/contract'

export function ContractDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const [contract, setContract] = useState<AwardedContractRecord | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)
  const [isLoading, setIsLoading] = useState(
    !isIntegrationMode && Boolean(id && user),
  )

  useEffect(() => {
    if (isIntegrationMode || !id || !user) return
    let active = true
    contractAdapter
      .getDemoSupplierContractById(id, user.id)
      .then((res) => {
        if (!active) return
        setContract(res.contract)
        setAccessDenied(res.accessDenied)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isIntegrationMode, user])

  return (
    <DashboardLayout
      title={
        contract ? `Contract ${contract.contractReference}` : 'Contract Details'
      }
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Awarded Contracts', href: ROUTES.SUPPLIER_CONTRACTS },
        { label: contract?.contractReference ?? 'Details' },
      ]}
      actions={
        <Link to={ROUTES.SUPPLIER_CONTRACTS}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          >
            Back to Awarded Contracts
          </Button>
        </Link>
      }
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading contract details" />
            <p className="text-sm text-[#64748B]">Loading contract details...</p>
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
              Contract Access Restricted to Winning Supplier
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#64748B]">
              Only the awarded supplier account can view this contract in the
              demo workflow.
            </p>
            <Link to={ROUTES.SUPPLIER_CONTRACTS} className="mt-5">
              <Button variant="primary" size="sm">
                Return to Awarded Contracts
              </Button>
            </Link>
          </div>
        </Card>
      ) : !contract ? (
        <EmptyState
          icon={Award}
          title="Contract not found"
          description="The requested contract could not be located."
          action={
            <Link to={ROUTES.SUPPLIER_CONTRACTS}>
              <Button variant="primary" size="sm">
                Return to Awarded Contracts
              </Button>
            </Link>
          }
        />
      ) : (
        <ContractDetails contract={contract} />
      )}
    </DashboardLayout>
  )
}

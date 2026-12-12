import { Award, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { DashboardLayout } from '../../components/layout'
import { AwardedContractCard } from '../../components/supplier/contracts/AwardedContractCard'
import { Button, Card, EmptyState, Spinner } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { contractAdapter } from '../../services/adapters/contractAdapter'
import type { AwardedContractRecord } from '../../types/contract'

export function AwardedContractsPage() {
  const { user } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const [contracts, setContracts] = useState<AwardedContractRecord[]>([])
  const [isLoading, setIsLoading] = useState(
    !isIntegrationMode && Boolean(user),
  )

  useEffect(() => {
    if (isIntegrationMode || !user) return
    let active = true
    contractAdapter
      .getDemoSupplierContracts(user.id)
      .then((list) => {
        if (active) setContracts(list)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [isIntegrationMode, user])

  return (
    <DashboardLayout
      title="Awarded Contracts"
      subtitle="View contracts awarded to your organization from the shared procurement store."
      breadcrumbs={[
        { label: 'Supplier Portal', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Awarded Contracts' },
      ]}
    >
      {isLoading ? (
        <Card variant="default" padding="lg">
          <div className="flex flex-col items-center justify-center gap-3 py-12">
            <Spinner size="lg" label="Loading awarded contracts" />
            <p className="text-sm text-[#64748B]">
              Loading awarded contracts...
            </p>
          </div>
        </Card>
      ) : contracts.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No awarded contracts for this account yet"
          description="Contracts appear here automatically when a buyer confirms an award for your submitted quotation."
          action={
            <Link to={ROUTES.SUPPLIER_BROWSE_TENDERS}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
              >
                Browse Open Tenders
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {contracts.map((contract) => (
            <AwardedContractCard key={contract.id} contract={contract} />
          ))}
        </div>
      )}
    </DashboardLayout>
  )
}

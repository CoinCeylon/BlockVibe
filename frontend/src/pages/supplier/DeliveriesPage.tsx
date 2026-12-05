import { RefreshCw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DeliveryFilters } from '../../components/delivery/DeliveryFilters'
import { DeliveryStats } from '../../components/delivery/DeliveryStats'
import { DeliveryTable } from '../../components/delivery/DeliveryTable'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Button } from '../../components/ui/Button'
import { Spinner } from '../../components/ui/Spinner'
import { ROUTES } from '../../constants/routes'
import { useSupplierDeliveries } from '../../hooks/useDeliveries'
import type { DeliveryFilterState } from '../../types/delivery'

export function DeliveriesPage() {
  const { deliveries, isLoading, error, reload } = useSupplierDeliveries()
  const [filters, setFilters] = useState<DeliveryFilterState>({
    search: '',
    status: 'All',
    sortBy: 'updated_desc',
  })

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    const matches = deliveries.filter((d) => {
      if (filters.status !== 'All' && d.status !== filters.status) return false
      if (!query) return true
      return (
        d.deliveryReference.toLowerCase().includes(query) ||
        d.contractReference.toLowerCase().includes(query) ||
        d.tenderTitle.toLowerCase().includes(query) ||
        d.purchasingOrganization.toLowerCase().includes(query)
      )
    })

    return [...matches].sort((a, b) => {
      if (filters.sortBy === 'updated_asc') {
        return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      }
      if (filters.sortBy === 'expected_asc') {
        return (
          new Date(a.expectedDeliveryDate).getTime() -
          new Date(b.expectedDeliveryDate).getTime()
        )
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [deliveries, filters])

  return (
    <DashboardLayout
      title="Deliveries"
      subtitle="Prepare delivery evidence for awarded contracts, track buyer inspections, and monitor delivery-gated settlement."
      breadcrumbs={[
        { label: 'Supplier Dashboard', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Deliveries' },
      ]}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void reload()}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Refresh
        </Button>
      }
    >
      <div className="space-y-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <>
            <DeliveryStats deliveries={deliveries} role="supplier" />
            <DeliveryFilters filters={filters} onChange={setFilters} />
            <DeliveryTable deliveries={filtered} role="supplier" />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

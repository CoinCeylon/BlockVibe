import { RefreshCw, SearchCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BackendDeliveryInspectionPanel } from '../../components/delivery/BackendDeliveryInspectionPanel'
import { DeliveryFilters } from '../../components/delivery/DeliveryFilters'
import { DeliveryStats } from '../../components/delivery/DeliveryStats'
import { DeliveryTable } from '../../components/delivery/DeliveryTable'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input } from '../../components/ui/Input'
import { Spinner } from '../../components/ui/Spinner'
import {
  getBuyerDeliveryInspectionRoute,
  ROUTES,
} from '../../constants/routes'
import { useContractDeliveries } from '../../hooks/useContractDeliveries'
import { useBuyerDeliveries } from '../../hooks/useDeliveries'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { DeliveryFilterState } from '../../types/delivery'

export function DeliveriesPage() {
  const { isIntegrationMode } = useIntegrationMode()
  const { deliveries, isLoading, error, reload } = useBuyerDeliveries()
  const [lookupContractId, setLookupContractId] = useState('')
  const [selectedContractId, setSelectedContractId] = useState<string | null>(
    null,
  )
  const contractDelivery = useContractDeliveries({
    contractId: selectedContractId,
  })
  const [filters, setFilters] = useState<DeliveryFilterState>({
    search: '',
    status: 'All',
    sortBy: 'updated_desc',
  })

  const inspectionQueue = useMemo(
    () =>
      deliveries.filter((d) =>
        ['Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(
          d.status,
        ),
      ),
    [deliveries],
  )

  const filtered = useMemo(() => {
    const query = filters.search.trim().toLowerCase()
    const matches = deliveries.filter((d) => {
      if (filters.status !== 'All' && d.status !== filters.status) return false
      if (!query) return true
      return (
        d.deliveryReference.toLowerCase().includes(query) ||
        d.contractReference.toLowerCase().includes(query) ||
        d.tenderTitle.toLowerCase().includes(query) ||
        d.supplierName.toLowerCase().includes(query)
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
      title="Deliveries & Inspection Queue"
      subtitle="Verify supplier product deliveries, inspect specification compliance, and unlock authorized escrow release."
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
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

        {isIntegrationMode ? (
          <div className="space-y-4">
            <Card variant="default" padding="md">
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  setSelectedContractId(lookupContractId.trim() || null)
                }}
              >
                <div className="min-w-[240px] flex-1">
                  <Input
                    label="Inspect Deliveries by Awarded Contract UUID"
                    value={lookupContractId}
                    onChange={(e) => setLookupContractId(e.target.value)}
                    placeholder="Enter backend contract UUID (GET /contracts/{contract_id}/deliveries)"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Load Contract Deliveries
                </Button>
              </form>
            </Card>

            <BackendDeliveryInspectionPanel
              mode="buyer"
              contractId={selectedContractId}
              deliveries={contractDelivery.deliveries}
              inspection={contractDelivery.inspection}
              selectedDeliveryId={contractDelivery.selectedDeliveryId}
              isEndpointEnabled={contractDelivery.isDeliveryEndpointEnabled}
              hasActiveOrAcceptedDelivery={
                contractDelivery.hasActiveOrAcceptedDelivery
              }
              isLoadingStatus={contractDelivery.isLoadingStatus}
              isMutating={contractDelivery.isMutating}
              statusError={contractDelivery.statusError}
              actionError={contractDelivery.actionError}
              notice={contractDelivery.deliveryNotice}
              onRefresh={() => void contractDelivery.reload()}
              onSelectDelivery={(delId) =>
                void contractDelivery.loadInspectionForDelivery(delId)
              }
              onSubmitInspection={(delId, payload) =>
                contractDelivery.submitInspection(delId, payload)
              }
            />
          </div>
        ) : isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : (
          <>
            <DeliveryStats deliveries={deliveries} role="buyer" />

            {inspectionQueue.length > 0 ? (
              <Card padding="md" className="border-amber-200 bg-amber-50/50">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                  <div className="flex items-center gap-2">
                    <SearchCheck
                      className="h-4 w-4 text-amber-700"
                      aria-hidden="true"
                    />
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Action Required: Pending Delivery Inspections
                    </h3>
                  </div>
                  <Badge variant="amber">{inspectionQueue.length} pending</Badge>
                </div>
                <div className="space-y-2">
                  {inspectionQueue.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-[#0F172A]">
                          {item.deliveryReference}
                        </span>{' '}
                        • {item.tenderTitle} ({item.supplierName})
                      </div>
                      <Link to={getBuyerDeliveryInspectionRoute(item.id)}>
                        <Button variant="primary" size="sm">
                          Inspect &amp; Decide
                        </Button>
                      </Link>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            <DeliveryFilters filters={filters} onChange={setFilters} />
            <DeliveryTable deliveries={filtered} role="buyer" />
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

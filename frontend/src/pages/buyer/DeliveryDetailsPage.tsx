import { ArrowLeft, SearchCheck, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuditTimeline } from '../../components/audit/AuditTimeline'
import { PaymentAuthorizationCard } from '../../components/buyer/deliveries/PaymentAuthorizationCard'
import { BackendDeliveryInspectionPanel } from '../../components/delivery/BackendDeliveryInspectionPanel'
import { DeliveryDetailsCard } from '../../components/delivery/DeliveryDetailsCard'
import { DeliveryEvidencePanel } from '../../components/delivery/DeliveryEvidencePanel'
import { DeliveryProgressTimeline } from '../../components/delivery/DeliveryProgressTimeline'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import {
  getBuyerDeliveryInspectionRoute,
  ROUTES,
} from '../../constants/routes'
import { useAuditEvents } from '../../hooks/useAuditRecords'
import { useContractDeliveries } from '../../hooks/useContractDeliveries'
import { useDeliveryInspection } from '../../hooks/useDeliveryInspection'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'

type DetailTab =
  | 'overview'
  | 'items'
  | 'evidence'
  | 'inspection'
  | 'payment'
  | 'activity'

export function DeliveryDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const { delivery, escrow, inspection, isLoading, error } =
    useDeliveryInspection(id)
  const contractDelivery = useContractDeliveries({
    deliveryId: isIntegrationMode ? (id ?? null) : null,
  })
  const { events } = useAuditEvents(delivery?.tenderId)
  const [activeTab, setActiveTab] = useState<DetailTab>('overview')

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'items', label: 'Delivered Items' },
    { id: 'evidence', label: 'Supporting Evidence' },
    { id: 'inspection', label: 'Inspection' },
    { id: 'payment', label: 'Payment Status' },
    { id: 'activity', label: 'Activity' },
  ]

  return (
    <DashboardLayout
      title={
        delivery ? `Delivery ${delivery.deliveryReference}` : 'Delivery Details'
      }
      subtitle={
        delivery
          ? `${delivery.tenderTitle} • ${delivery.supplierName}`
          : 'Inspect submitted handover records, checklist results, and escrow status.'
      }
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Deliveries', href: ROUTES.BUYER_DELIVERIES },
        { label: delivery?.deliveryReference ?? 'Delivery Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.BUYER_DELIVERIES}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Back to Deliveries
            </Button>
          </Link>
          {delivery &&
          ['Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(
            delivery.status,
          ) ? (
            <Link to={getBuyerDeliveryInspectionRoute(delivery.id)}>
              <Button
                variant="primary"
                size="sm"
                leftIcon={
                  <SearchCheck className="h-3.5 w-3.5" aria-hidden="true" />
                }
              >
                Open Product Inspection
              </Button>
            </Link>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        {error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {isIntegrationMode ? (
          <BackendDeliveryInspectionPanel
            mode="buyer"
            contractId={contractDelivery.inspection?.contractId ?? null}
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
        ) : isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : !delivery ? (
          <EmptyState
            icon={Truck}
            title="Delivery record not found"
            description="Return to Buyer Deliveries to view awarded contract deliveries."
          />
        ) : (
          <>
            <DeliveryDetailsCard delivery={delivery} />

            <div className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    activeTab === t.id
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {activeTab === 'overview' ? (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <DeliveryProgressTimeline delivery={delivery} escrow={escrow} />
                <PaymentAuthorizationCard
                  delivery={delivery}
                  escrow={escrow}
                />
              </div>
            ) : null}

            {activeTab === 'items' ? (
              <div className="space-y-3">
                {delivery.items.map((item) => (
                  <Card
                    key={item.tenderItemId}
                    padding="md"
                    className="border-[#E2E8F0] bg-white text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        {item.deliveredProductName} (
                        {item.deliveredBrandAndModel})
                      </h3>
                      <Badge
                        variant={
                          item.deliveredQuantity < item.requiredQuantity
                            ? 'amber'
                            : 'emerald'
                        }
                      >
                        {item.deliveredQuantity} / {item.requiredQuantity}{' '}
                        {item.unit}
                      </Badge>
                    </div>
                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <dt className="text-[#64748B]">Required Specifications</dt>
                        <dd className="text-[#0F172A]">{item.requiredSpecs}</dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Delivered Specifications</dt>
                        <dd className="text-[#0F172A]">{item.deliveredSpecs}</dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Warranty &amp; Condition</dt>
                        <dd className="text-[#0F172A]">
                          {item.warrantyDuration} • {item.itemCondition}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#64748B]">Serial Numbers</dt>
                        <dd className="font-mono text-[#0F172A]">
                          {item.serialNumbers || 'Not provided'}
                        </dd>
                      </div>
                    </dl>
                  </Card>
                ))}
              </div>
            ) : null}

            {activeTab === 'evidence' ? (
              <DeliveryEvidencePanel evidence={delivery.evidence} />
            ) : null}

            {activeTab === 'inspection' ? (
              <Card padding="md" className="border-[#E2E8F0] bg-white text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Inspection Status:{' '}
                      {inspection?.status ?? 'Awaiting Inspection Start'}
                    </h3>
                    <p className="mt-0.5 text-[#64748B]">
                      {inspection?.overallSummary ||
                        'Open the interactive inspection checklist to record results and issue acceptance or rejection.'}
                    </p>
                  </div>
                  <Link to={getBuyerDeliveryInspectionRoute(delivery.id)}>
                    <Button variant="primary" size="sm">
                      Go to Product Inspection
                    </Button>
                  </Link>
                </div>
              </Card>
            ) : null}

            {activeTab === 'payment' ? (
              <PaymentAuthorizationCard delivery={delivery} escrow={escrow} />
            ) : null}

            {activeTab === 'activity' ? (
              <AuditTimeline
                events={events}
                title="Tender & Delivery Activity History"
              />
            ) : null}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

import { ArrowLeft, ShieldAlert, Truck } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { BackendDeliveryInspectionPanel } from '../../components/delivery/BackendDeliveryInspectionPanel'
import { DeliveryDetailsCard } from '../../components/delivery/DeliveryDetailsCard'
import { DeliveryEvidencePanel } from '../../components/delivery/DeliveryEvidencePanel'
import { DeliveryProgressTimeline } from '../../components/delivery/DeliveryProgressTimeline'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import {
  getSupplierContractDetailsRoute,
  getSupplierCreateDeliveryRoute,
  getSupplierPaymentDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useContractDeliveries } from '../../hooks/useContractDeliveries'
import { useSupplierDeliveryDetails } from '../../hooks/useDeliveries'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { canSubmitDelivery } from '../../utils/deliveryStateMachine'

export function DeliveryDetailsPage() {
  const { id } = useParams<{ id: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const { delivery, escrow, accessDenied, isLoading, error } =
    useSupplierDeliveryDetails(id)
  const contractDelivery = useContractDeliveries({
    deliveryId: isIntegrationMode ? (id ?? null) : null,
  })

  const canResubmit = delivery ? canSubmitDelivery(delivery).allowed : false

  return (
    <DashboardLayout
      title={
        delivery ? `Delivery ${delivery.deliveryReference}` : 'Delivery Details'
      }
      subtitle={
        delivery
          ? `${delivery.tenderTitle} • ${delivery.purchasingOrganization}`
          : 'Review delivery progress, evidence, and linked payment protection.'
      }
      breadcrumbs={[
        { label: 'Supplier Dashboard', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Deliveries', href: ROUTES.SUPPLIER_DELIVERIES },
        { label: delivery?.deliveryReference ?? 'Delivery Details' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to={ROUTES.SUPPLIER_DELIVERIES}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Back to Deliveries
            </Button>
          </Link>
          {delivery && canResubmit ? (
            <Link to={getSupplierCreateDeliveryRoute(delivery.contractId)}>
              <Button variant="primary" size="sm">
                {delivery.status === 'Rejected' ||
                delivery.status === 'Correction Required'
                  ? 'Resubmit Corrected Delivery'
                  : 'Prepare / Edit Delivery'}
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
            mode="supplier"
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
            onSubmitDelivery={(payload) =>
              contractDelivery.submitDelivery(payload)
            }
          />
        ) : isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner />
          </div>
        ) : accessDenied ? (
          <Card padding="lg" className="border-red-200 bg-red-50/70">
            <div className="flex items-start gap-3">
              <ShieldAlert
                className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Access Restricted
                </h2>
                <p className="mt-1 text-xs text-[#64748B]">
                  You can only access delivery records belonging to your
                  awarded contracts.
                </p>
              </div>
            </div>
          </Card>
        ) : !delivery ? (
          <EmptyState
            icon={Truck}
            title="Delivery record not found"
            description="Return to Supplier Deliveries to select an awarded contract delivery."
          />
        ) : (
          <>
            <DeliveryDetailsCard delivery={delivery} />

            <div className="flex flex-wrap gap-2">
              <Link to={getSupplierContractDetailsRoute(delivery.contractId)}>
                <Button variant="outline" size="sm">
                  View Awarded Contract
                </Button>
              </Link>
              <Link
                to={
                  escrow
                    ? getSupplierPaymentDetailsRoute(escrow.id)
                    : ROUTES.SUPPLIER_PAYMENTS
                }
              >
                <Button variant="outline" size="sm">
                  View Escrow &amp; Payment Status
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <DeliveryProgressTimeline delivery={delivery} escrow={escrow} />
              <DeliveryEvidencePanel evidence={delivery.evidence} />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

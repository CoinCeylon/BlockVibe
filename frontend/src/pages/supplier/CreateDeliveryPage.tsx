import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { BackendDeliveryInspectionPanel } from '../../components/delivery/BackendDeliveryInspectionPanel'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { DeliveryForm } from '../../components/supplier/deliveries/DeliveryForm'
import { Button } from '../../components/ui/Button'
import { ROUTES } from '../../constants/routes'
import { useContractDeliveries } from '../../hooks/useContractDeliveries'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'

export function CreateDeliveryPage() {
  const { contractId } = useParams<{ contractId: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const contractDelivery = useContractDeliveries({
    contractId: isIntegrationMode ? (contractId ?? null) : null,
  })

  return (
    <DashboardLayout
      title="Prepare & Submit Delivery"
      subtitle="Enter delivered product quantities, handover details, and supporting evidence for buyer verification."
      breadcrumbs={[
        { label: 'Supplier Dashboard', href: ROUTES.SUPPLIER_DASHBOARD },
        { label: 'Deliveries', href: ROUTES.SUPPLIER_DELIVERIES },
        { label: 'Create Delivery' },
      ]}
      actions={
        <Link to={ROUTES.SUPPLIER_DELIVERIES}>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Back to Deliveries
          </Button>
        </Link>
      }
    >
      {!contractId ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          Missing awarded contract identifier.
        </div>
      ) : isIntegrationMode ? (
        <BackendDeliveryInspectionPanel
          mode="supplier"
          contractId={contractId}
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
      ) : (
        <DeliveryForm contractId={contractId} />
      )}
    </DashboardLayout>
  )
}

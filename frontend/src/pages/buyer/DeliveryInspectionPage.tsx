import { ArrowLeft, CheckCircle2, PlayCircle, Truck, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { DeliveryAcceptanceModal } from '../../components/buyer/deliveries/DeliveryAcceptanceModal'
import { DeliveryRejectionModal } from '../../components/buyer/deliveries/DeliveryRejectionModal'
import { InspectionChecklist } from '../../components/buyer/deliveries/InspectionChecklist'
import { InspectionSummary } from '../../components/buyer/deliveries/InspectionSummary'
import { PaymentAuthorizationCard } from '../../components/buyer/deliveries/PaymentAuthorizationCard'
import { BackendDeliveryInspectionPanel } from '../../components/delivery/BackendDeliveryInspectionPanel'
import { DeliveryDetailsCard } from '../../components/delivery/DeliveryDetailsCard'
import { DeliveryEvidencePanel } from '../../components/delivery/DeliveryEvidencePanel'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Spinner } from '../../components/ui/Spinner'
import {
  getBuyerDeliveryDetailsRoute,
  ROUTES,
} from '../../constants/routes'
import { useContractDeliveries } from '../../hooks/useContractDeliveries'
import { useDeliveryInspection } from '../../hooks/useDeliveryInspection'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { canStartInspection } from '../../utils/deliveryStateMachine'
import { evaluateInspectionCompletion } from '../../utils/inspectionValidator'

export function DeliveryInspectionPage() {
  const { id } = useParams<{ id: string }>()
  const { isIntegrationMode } = useIntegrationMode()
  const {
    delivery,
    escrow,
    inspection,
    isLoading,
    isMutating,
    error,
    beginInspection,
    updateCheck,
    saveFindings,
    finalizeChecklist,
    confirmAcceptance,
    confirmRejection,
  } = useDeliveryInspection(id)
  const contractDelivery = useContractDeliveries({
    deliveryId: isIntegrationMode ? (id ?? null) : null,
  })

  const [acceptOpen, setAcceptOpen] = useState(false)
  const [rejectOpen, setRejectOpen] = useState(false)

  const validation = evaluateInspectionCompletion(delivery, inspection)
  const isLockedDecision =
    delivery?.status === 'Accepted' || delivery?.status === 'Completed'
  const canStart = delivery ? canStartInspection(delivery).allowed : false

  return (
    <DashboardLayout
      title={
        delivery
          ? `Product Inspection — ${delivery.deliveryReference}`
          : 'Product Inspection'
      }
      subtitle="Verify physical product compliance against tender rules and awarded offer before authorizing settlement."
      breadcrumbs={[
        { label: 'Buyer Dashboard', href: ROUTES.BUYER_DASHBOARD },
        { label: 'Deliveries', href: ROUTES.BUYER_DELIVERIES },
        {
          label: delivery?.deliveryReference ?? 'Details',
          href: id ? getBuyerDeliveryDetailsRoute(id) : ROUTES.BUYER_DELIVERIES,
        },
        { label: 'Inspection' },
      ]}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={
              id ? getBuyerDeliveryDetailsRoute(id) : ROUTES.BUYER_DELIVERIES
            }
          >
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Delivery Overview
            </Button>
          </Link>
          {delivery && !isLockedDecision && inspection ? (
            <>
              <Button
                variant="danger"
                size="sm"
                leftIcon={
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={() => setRejectOpen(true)}
              >
                Reject / Request Correction
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!validation.canAccept}
                leftIcon={
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                }
                onClick={() => setAcceptOpen(true)}
              >
                Accept Delivery
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      <div className="space-y-6">
        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700"
          >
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
            description="Return to Buyer Deliveries to select a submitted delivery."
          />
        ) : (
          <>
            <DeliveryDetailsCard delivery={delivery} />

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <InspectionSummary delivery={delivery} inspection={inspection} />
              <PaymentAuthorizationCard delivery={delivery} escrow={escrow} />
            </div>

            {!inspection ? (
              <Card padding="lg" className="border-[#E2E8F0] bg-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-semibold text-[#0F172A]">
                      Initialize Inspection Checklist
                    </h3>
                    <p className="mt-1 text-xs text-[#64748B]">
                      {canStart
                        ? 'Open the 9-point mandatory verification checklist comparing tender requirements, awarded offer, and submitted delivery items.'
                        : `Inspection cannot start while delivery status is "${delivery.status}".`}
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!canStart}
                    isLoading={isMutating}
                    leftIcon={
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    }
                    onClick={() => void beginInspection()}
                  >
                    Start Inspection
                  </Button>
                </div>
              </Card>
            ) : (
              <InspectionChecklist
                inspection={inspection}
                disabled={isLockedDecision}
                isMutating={isMutating}
                onUpdateCheck={updateCheck}
                onSaveFindings={saveFindings}
                onCompleteInspection={finalizeChecklist}
              />
            )}

            <DeliveryEvidencePanel evidence={delivery.evidence} />

            {delivery && !isLockedDecision && inspection ? (
              <>
                <DeliveryAcceptanceModal
                  delivery={delivery}
                  inspection={inspection}
                  isOpen={acceptOpen}
                  isSubmitting={isMutating}
                  onClose={() => setAcceptOpen(false)}
                  onConfirmAccept={async (summary) => {
                    const res = await confirmAcceptance(summary)
                    if (res) setAcceptOpen(false)
                  }}
                />
                <DeliveryRejectionModal
                  delivery={delivery}
                  inspection={inspection}
                  isOpen={rejectOpen}
                  isSubmitting={isMutating}
                  onClose={() => setRejectOpen(false)}
                  onConfirmReject={async (reason, actionReq, mode) => {
                    const res = await confirmRejection(reason, actionReq, mode)
                    if (res) setRejectOpen(false)
                  }}
                />
              </>
            ) : null}
          </>
        )}
      </div>
    </DashboardLayout>
  )
}

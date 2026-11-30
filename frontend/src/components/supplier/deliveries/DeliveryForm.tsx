import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  getSupplierDeliveryDetailsRoute,
  ROUTES,
} from '../../../constants/routes'
import { useDeliveryForm } from '../../../hooks/useDeliveryForm'
import { canSubmitDelivery } from '../../../utils/deliveryStateMachine'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { EmptyState } from '../../ui/EmptyState'
import { Spinner } from '../../ui/Spinner'
import { ContractInformationStep } from './ContractInformationStep'
import { DeliveredItemsStep } from './DeliveredItemsStep'
import { DeliveryEvidenceStep } from './DeliveryEvidenceStep'
import { DeliveryFormStepper } from './DeliveryFormStepper'
import { DeliveryInformationStep } from './DeliveryInformationStep'
import { DeliveryReviewStep } from './DeliveryReviewStep'

interface DeliveryFormProps {
  contractId: string
}

export function DeliveryForm({ contractId }: DeliveryFormProps) {
  const {
    context,
    step,
    goToStep,
    items,
    setItems,
    actualDeliveryDate,
    setActualDeliveryDate,
    deliveryLocation,
    setDeliveryLocation,
    deliveryMethod,
    setDeliveryMethod,
    deliveryContactPerson,
    setDeliveryContactPerson,
    deliveryReference,
    setDeliveryReference,
    trackingReference,
    setTrackingReference,
    additionalNotes,
    setAdditionalNotes,
    evidence,
    setEvidence,
    isLoading,
    isSaving,
    fieldErrors,
    submitError,
    submittedRecord,
    handleSaveDraft,
    handleSubmitDelivery,
  } = useDeliveryForm(contractId)

  const [draftNotice, setDraftNotice] = useState<string | null>(null)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    )
  }

  if (!context) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="Awarded contract not available"
        description="Deliveries can only be created from an existing awarded contract."
      />
    )
  }

  if (context.accessDenied) {
    return (
      <Card padding="lg" className="border-red-200 bg-red-50/70">
        <div className="flex items-start gap-3">
          <ShieldAlert
            className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              Access Restricted
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Only the winning supplier for this awarded contract may prepare or
              submit delivery documentation.
            </p>
            <Link to={ROUTES.SUPPLIER_DELIVERIES} className="mt-3 inline-block">
              <Button variant="outline" size="sm">
                Return to My Deliveries
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    )
  }

  if (submittedRecord) {
    return (
      <Card padding="lg" className="border-emerald-200 bg-emerald-50/60">
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-0.5 h-6 w-6 shrink-0 text-[#059669]"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              Delivery Submitted for Buyer Inspection
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Delivery{' '}
              <span className="font-semibold text-[#0F172A]">
                {submittedRecord.deliveryReference}
              </span>{' '}
              for contract{' '}
              <span className="font-semibold text-[#0F172A]">
                {submittedRecord.contractReference}
              </span>{' '}
              is now <span className="font-semibold">Awaiting Inspection</span>.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={getSupplierDeliveryDetailsRoute(submittedRecord.id)}>
                <Button variant="primary" size="sm">
                  View Delivery Timeline
                </Button>
              </Link>
              <Link to={ROUTES.SUPPLIER_DELIVERIES}>
                <Button variant="outline" size="sm">
                  Back to Deliveries
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  const activeCheck = context.existingDelivery
    ? canSubmitDelivery(context.existingDelivery)
    : { allowed: true, reason: '' }

  if (!activeCheck.allowed && context.existingDelivery) {
    return (
      <Card padding="lg" className="border-amber-200 bg-amber-50/60">
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
            aria-hidden="true"
          />
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              Active Submission Locked
            </h3>
            <p className="mt-1 text-xs text-[#64748B]">{activeCheck.reason}</p>
            <Link
              to={getSupplierDeliveryDetailsRoute(context.existingDelivery.id)}
              className="mt-3 inline-block"
            >
              <Button variant="outline" size="sm">
                Inspect Submitted Delivery
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <DeliveryFormStepper
        currentStep={step}
        onStepClick={(next) => {
          setDraftNotice(null)
          goToStep(next)
        }}
      />

      {submitError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700"
        >
          {submitError}
        </div>
      ) : null}

      {draftNotice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-800">
          {draftNotice}
        </div>
      ) : null}

      {step === 1 ? (
        <div className="space-y-4">
          <ContractInformationStep
            tender={context.tender}
            winningQuote={context.winningQuote}
          />
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={() => goToStep(2)}>
              Next: Delivered Items
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-4">
          <DeliveredItemsStep
            items={items}
            errors={fieldErrors}
            onChange={setItems}
          />
          <div className="flex justify-between">
            <Button variant="outline" size="sm" onClick={() => goToStep(1)}>
              Back
            </Button>
            <Button variant="primary" size="sm" onClick={() => goToStep(3)}>
              Next: Delivery Details
            </Button>
          </div>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-4">
          <DeliveryInformationStep
            actualDeliveryDate={actualDeliveryDate}
            deliveryLocation={deliveryLocation}
            deliveryMethod={deliveryMethod}
            deliveryContactPerson={deliveryContactPerson}
            deliveryReference={deliveryReference}
            trackingReference={trackingReference}
            additionalNotes={additionalNotes}
            errors={fieldErrors}
            onFieldChange={(field, value) => {
              if (field === 'actualDeliveryDate') setActualDeliveryDate(value)
              if (field === 'deliveryLocation') setDeliveryLocation(value)
              if (field === 'deliveryMethod') setDeliveryMethod(value)
              if (field === 'deliveryContactPerson')
                setDeliveryContactPerson(value)
              if (field === 'deliveryReference') setDeliveryReference(value)
              if (field === 'trackingReference') setTrackingReference(value)
              if (field === 'additionalNotes') setAdditionalNotes(value)
            }}
          />
          <div className="flex justify-between">
            <Button variant="outline" size="sm" onClick={() => goToStep(2)}>
              Back
            </Button>
            <Button variant="primary" size="sm" onClick={() => goToStep(4)}>
              Next: Supporting Evidence
            </Button>
          </div>
        </div>
      ) : null}

      {step === 4 ? (
        <div className="space-y-4">
          <DeliveryEvidenceStep evidence={evidence} onChange={setEvidence} />
          <div className="flex justify-between">
            <Button variant="outline" size="sm" onClick={() => goToStep(3)}>
              Back
            </Button>
            <Button variant="primary" size="sm" onClick={() => goToStep(5)}>
              Next: Review &amp; Submit
            </Button>
          </div>
        </div>
      ) : null}

      {step === 5 ? (
        <DeliveryReviewStep
          tender={context.tender}
          winningQuote={context.winningQuote}
          items={items}
          actualDeliveryDate={actualDeliveryDate}
          deliveryLocation={deliveryLocation}
          deliveryMethod={deliveryMethod}
          deliveryContactPerson={deliveryContactPerson}
          deliveryReference={deliveryReference}
          trackingReference={trackingReference}
          additionalNotes={additionalNotes}
          evidence={evidence}
          isSaving={isSaving}
          onBack={() => goToStep(4)}
          onSaveDraft={async () => {
            const saved = await handleSaveDraft()
            if (saved) {
              setDraftNotice(
                `Draft saved for ${saved.deliveryReference}. You may return anytime to finish and submit.`,
              )
            }
          }}
          onConfirmSubmit={async () => {
            await handleSubmitDelivery()
          }}
        />
      ) : null}
    </div>
  )
}

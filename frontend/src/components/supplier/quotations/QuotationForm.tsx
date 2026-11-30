import { AlertCircle, ArrowLeft, ArrowRight, Save, Send } from 'lucide-react'
import { useState } from 'react'
import { useQuotationForm } from '../../../hooks/useQuotationForm'
import type { AuthUser } from '../../../types/auth'
import type { QuotationFormValues } from '../../../types/quotation'
import type { Tender } from '../../../types/tender'
import { calculateQuotationPricing } from '../../../utils/quotationCalculations'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Button, Card, Modal } from '../../ui'
import { DeliveryTermsStep } from './DeliveryTermsStep'
import { DocumentUploadStep } from './DocumentUploadStep'
import { EligibilityStep } from './EligibilityStep'
import { ProductPricingStep } from './ProductPricingStep'
import { QuotationFormStepper } from './QuotationFormStepper'
import { QuotationReviewStep } from './QuotationReviewStep'
import { SupplierInformationStep } from './SupplierInformationStep'

export interface QuotationFormProps {
  tender: Tender
  user: AuthUser
  initialValues: QuotationFormValues
  existingDraftId?: string
  onCancel?: () => void
}

export function QuotationForm({
  tender,
  user,
  initialValues,
  existingDraftId,
  onCancel,
}: QuotationFormProps) {
  const {
    step,
    values,
    setValues,
    supplierInfoErrors,
    setSupplierInfoErrors,
    itemErrors,
    setItemErrors,
    deliveryErrors,
    setDeliveryErrors,
    eligibilityErrors,
    setEligibilityErrors,
    isSubmitting,
    submitError,
    savedRecord,
    goNext,
    goBack,
    saveDraft,
    submitFinal,
  } = useQuotationForm(tender, user, initialValues, existingDraftId)

  const [confirmModalOpen, setConfirmModalOpen] = useState(false)

  const pricing = calculateQuotationPricing(
    values.items,
    Number(values.taxRatePercent) || 0,
    Number(values.discountAmount) || 0,
  )

  const handleConfirmSubmit = async () => {
    setConfirmModalOpen(false)
    await submitFinal()
  }

  return (
    <>
      <Card variant="default" padding="lg">
        <QuotationFormStepper currentStep={step} />

        {submitError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        )}

        {step === 1 && (
          <SupplierInformationStep
            info={values.supplierInfo}
            errors={supplierInfoErrors}
            onChange={(supplierInfo) => {
              setValues((prev) => ({ ...prev, supplierInfo }))
              setSupplierInfoErrors({})
            }}
          />
        )}

        {step === 2 && (
          <ProductPricingStep
            items={values.items}
            taxRatePercent={values.taxRatePercent}
            discountAmount={values.discountAmount}
            buyerMaxBudget={tender.maxBudget}
            errors={itemErrors}
            onItemsChange={(items) => {
              setValues((prev) => ({ ...prev, items }))
              setItemErrors({})
            }}
            onTaxChange={(taxRatePercent) =>
              setValues((prev) => ({ ...prev, taxRatePercent }))
            }
            onDiscountChange={(discountAmount) =>
              setValues((prev) => ({ ...prev, discountAmount }))
            }
          />
        )}

        {step === 3 && (
          <DeliveryTermsStep
            terms={values.deliveryTerms}
            tender={tender}
            errors={deliveryErrors}
            onChange={(deliveryTerms) => {
              setValues((prev) => ({ ...prev, deliveryTerms }))
              setDeliveryErrors({})
            }}
          />
        )}

        {step === 4 && (
          <DocumentUploadStep
            documents={values.documents}
            requiredSupportingDocs={
              tender.eligibilityRequirements.supportingDocuments
            }
            onChange={(documents) =>
              setValues((prev) => ({ ...prev, documents }))
            }
          />
        )}

        {step === 5 && (
          <EligibilityStep
            declarations={values.eligibilityDeclarations}
            buyerRequirements={tender.eligibilityRequirements}
            errors={eligibilityErrors}
            onChange={(eligibilityDeclarations) => {
              setValues((prev) => ({ ...prev, eligibilityDeclarations }))
              setEligibilityErrors({})
            }}
          />
        )}

        {step === 6 && (
          <QuotationReviewStep
            values={values}
            tender={tender}
            savedRecord={savedRecord}
          />
        )}

        {!savedRecord && (
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
            <div className="flex items-center gap-2.5">
              {step > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={goBack}
                  disabled={isSubmitting}
                  leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                >
                  Back
                </Button>
              )}
              {onCancel && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={onCancel}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                type="button"
                variant="secondary"
                isLoading={isSubmitting}
                onClick={() => void saveDraft()}
                leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
              >
                Save Draft
              </Button>

              {step < 6 ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={goNext}
                  rightIcon={
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  }
                >
                  Continue
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  isLoading={isSubmitting}
                  onClick={() => setConfirmModalOpen(true)}
                  leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                >
                  Submit Quotation
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>

      <Modal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Confirm Quotation Submission"
        description="Submitted quotations cannot be edited within the initial demo workflow."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmModalOpen(false)}
            >
              Review Again
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              onClick={() => void handleConfirmSubmit()}
            >
              Confirm Submit
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-[#64748B]">
          <p>
            Tender:{' '}
            <span className="font-semibold text-[#0F172A]">
              {tender.reference} — {tender.title}
            </span>
          </p>
          <p>
            Quotation Total:{' '}
            <span className="font-bold text-[#059669]">
              {formatLkr(pricing.totalAmount)}
            </span>
          </p>
          <p className="text-xs">
            Once submitted, the buyer&apos;s quotation count updates and an
            anonymous submission reference is issued for pre-deadline display.
          </p>
        </div>
      </Modal>
    </>
  )
}

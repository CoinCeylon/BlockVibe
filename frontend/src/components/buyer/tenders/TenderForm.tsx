import { AlertCircle, ArrowLeft, ArrowRight, RefreshCw, Save, Send } from 'lucide-react'
import { useState } from 'react'
import { useIntegrationMode } from '../../../hooks/useIntegrationMode'
import { useTenderForm } from '../../../hooks/useTenderForm'
import type { Tender, TenderFormValues } from '../../../types/tender'
import { formatLkr } from '../../../utils/tenderFormatters'
import { Button, Card, Modal } from '../../ui'
import { EvaluationCriteriaForm } from './EvaluationCriteriaForm'
import { SupplierRequirementsForm } from './SupplierRequirementsForm'
import { TenderBasicInfo } from './TenderBasicInfo'
import { TenderBudgetTimeline } from './TenderBudgetTimeline'
import { TenderFormStepper } from './TenderFormStepper'
import { TenderItemsForm } from './TenderItemsForm'
import { TenderReview } from './TenderReview'

export interface TenderFormProps {
  initialValues: TenderFormValues
  editingTenderId?: string
  baselineTender?: Tender
  onCancel?: () => void
}

export function TenderForm({
  initialValues,
  editingTenderId,
  baselineTender,
  onCancel,
}: TenderFormProps) {
  const { isIntegrationMode } = useIntegrationMode()
  const {
    step,
    values,
    setValues,
    baselineTender: currentBaseline,
    basicErrors,
    setBasicErrors,
    itemsErrors,
    setItemsErrors,
    budgetErrors,
    setBudgetErrors,
    eligibilityErrors,
    setEligibilityErrors,
    isSubmitting,
    submitError,
    conflictState,
    savedTender,
    goNext,
    goBack,
    submitTender,
    applyLatestRevisionValues,
    keepEditsAgainstLatestRevision,
  } = useTenderForm(initialValues, editingTenderId, baselineTender)

  const [publishModalOpen, setPublishModalOpen] = useState(false)

  const handleFieldChange = <K extends keyof TenderFormValues>(
    field: K,
    nextValue: TenderFormValues[K],
  ) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }))
    setBasicErrors((prev) => ({ ...prev, [field]: undefined }))
    setBudgetErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  const handleConfirmPublish = async () => {
    setPublishModalOpen(false)
    await submitTender(true)
  }

  return (
    <>
      <Card variant="default" padding="lg">
        <TenderFormStepper currentStep={step} />

        {conflictState && (
          <div
            role="alert"
            className="mb-5 space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950"
          >
            <div className="flex items-start gap-2.5">
              <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Revision Conflict Detected (HTTP 409)
                </p>
                <p className="mt-1 leading-relaxed">{conflictState.message}</p>
                <p className="mt-1.5 font-mono text-[11px] text-amber-900">
                  Latest server revision: v{conflictState.latestTender.ruleVersion ?? '—'} ·
                  Title: {conflictState.latestTender.title} · Budget:{' '}
                  {formatLkr(conflictState.latestTender.maxBudget)}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={keepEditsAgainstLatestRevision}
              >
                Keep My Edits &amp; Retry Against Rev. v
                {conflictState.latestTender.ruleVersion ?? 'latest'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={applyLatestRevisionValues}
              >
                Load Latest Server Values
              </Button>
            </div>
          </div>
        )}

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
          <TenderBasicInfo
            values={values}
            errors={basicErrors}
            onFieldChange={handleFieldChange}
          />
        )}

        {step === 2 && (
          <TenderItemsForm
            items={values.items}
            validation={itemsErrors}
            baselineLockedCount={
              isIntegrationMode && editingTenderId
                ? (currentBaseline?.items.length ?? 0)
                : 0
            }
            onChangeItems={(items) => {
              setValues((prev) => ({ ...prev, items }))
              setItemsErrors({ rowErrors: {} })
            }}
          />
        )}

        {step === 3 && (
          <TenderBudgetTimeline
            values={values}
            errors={budgetErrors}
            onFieldChange={handleFieldChange}
          />
        )}

        {step === 4 && (
          <SupplierRequirementsForm
            requirements={values.eligibilityRequirements}
            errors={eligibilityErrors}
            onChange={(eligibilityRequirements) => {
              setValues((prev) => ({ ...prev, eligibilityRequirements }))
              setEligibilityErrors({})
            }}
          />
        )}

        {step === 5 && (
          <EvaluationCriteriaForm
            criteria={values.evaluationCriteria}
            onChange={(evaluationCriteria) =>
              setValues((prev) => ({ ...prev, evaluationCriteria }))
            }
          />
        )}

        {step === 6 && (
          <TenderReview values={values} savedTender={savedTender} />
        )}

        {!savedTender && (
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
                <>
                  <Button
                    type="button"
                    variant={isIntegrationMode ? 'primary' : 'secondary'}
                    disabled={isSubmitting}
                    isLoading={isSubmitting}
                    onClick={() => void submitTender(false)}
                    leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
                  >
                    {editingTenderId ? 'Save Draft Changes' : 'Save as Draft'}
                  </Button>
                  <Button
                    type="button"
                    variant={isIntegrationMode ? 'outline' : 'primary'}
                    disabled={isIntegrationMode || isSubmitting}
                    isLoading={!isIntegrationMode && isSubmitting}
                    title={
                      isIntegrationMode
                        ? 'Publication and blockchain anchoring endpoints are not yet implemented.'
                        : undefined
                    }
                    onClick={() => setPublishModalOpen(true)}
                    leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}
                  >
                    {isIntegrationMode ? 'Publish (Pending API)' : 'Publish Tender'}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </Card>

      <Modal
        isOpen={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        title="Confirm Tender Publication"
        description="Publishing opens this demonstration tender for quotation submissions and locks its evaluation rules in the demo workflow."
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPublishModalOpen(false)}
            >
              Review Again
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              onClick={() => void handleConfirmPublish()}
            >
              Confirm Publish
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm text-[#64748B]">
          <p>
            Tender:{' '}
            <span className="font-semibold text-[#0F172A]">{values.title}</span>
          </p>
          <p>
            Evaluation Rule:{' '}
            <span className="font-semibold text-[#059669]">
              {values.evaluationCriteria.primaryMethod}
            </span>
          </p>
          <p className="text-xs">
            Note: In this frontend demo, published tenders cannot be edited and
            must be duplicated or cancelled if changes are required.
          </p>
        </div>
      </Modal>
    </>
  )
}

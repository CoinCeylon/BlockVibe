import { useState } from 'react'
import { isIntegrationMode } from '../config/featureFlags'
import { isAppApiError } from '../services/api/apiErrors'
import { tenderAdapter } from '../services/adapters/tenderAdapter'
import type { FieldErrors } from '../types/auth'
import type { Tender, TenderFormValues, TenderItem } from '../types/tender'
import { extractAuthErrorMessage } from '../utils/authErrors'
import {
  formatEditableBudgetFromTender,
  toDateTimeLocalInputValue,
} from '../utils/tenderMappers'
import {
  validateSupplierRequirements,
  validateTenderBasicInfo,
  validateTenderBudgetTimeline,
  validateTenderItems,
} from '../utils/tenderValidation'
import type {
  BasicInfoErrorField,
  BudgetTimelineErrorField,
  EligibilityErrorField,
  ItemsValidationResult,
} from '../utils/tenderValidation'
import { useAuth } from './useAuth'

export interface RevisionConflictState {
  message: string
  latestTender: Tender
}

export function createEmptyTenderItem(): TenderItem {
  return {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    description: '',
    quantity: 1,
    unit: 'unit',
    technicalSpecifications: '',
    minimumWarranty: '',
    minWarrantyMonths: 24,
    additionalRequirements: '',
  }
}

export function createDefaultTenderFormValues(
  organizationName = 'Demo University',
  contactPerson = 'Nadia Perera',
  contactEmail = 'buyer@fairtender.demo',
): TenderFormValues {
  return {
    title: '',
    category: '',
    organizationName,
    department: '',
    description: '',
    contactPerson,
    contactEmail,
    items: [createEmptyTenderItem()],
    maxBudget: '',
    currency: 'LKR',
    submissionDeadline: '',
    expectedDeliveryDate: '',
    deliveryLocation: '',
    paymentTerms: '100% escrow release upon verified delivery confirmation',
    commercialConditions: '',
    eligibilityRequirements: {
      verifiedBusinessRegistration: true,
      minimumYearsExperience: 2,
      minimumWarrantyYears: 2,
      maxDeliveryDays: 14,
      requiredCertifications: ['Business Registration Certificate'],
      supportingDocuments: ['Technical Specification Compliance Sheet'],
      financialEligibilityNote: '',
    },
    evaluationCriteria: {
      primaryMethod: 'Lowest Qualified Price',
      requireMandatoryEligibility: true,
      requireTechnicalCompliance: true,
      rulesLockedInDemo: false,
      futureWeightedScoringPreview: {
        technicalWeight: 40,
        priceWeight: 45,
        deliveryWeight: 15,
      },
    },
  }
}

export function tenderToFormValues(tender: Tender): TenderFormValues {
  const integrationMode = isIntegrationMode()

  return {
    title: tender.title,
    category: tender.category,
    organizationName: tender.organizationName,
    department: tender.department,
    description: tender.description,
    contactPerson: tender.contactPerson,
    contactEmail: tender.contactEmail,
    items: tender.items.map((item) => ({ ...item })),
    maxBudget: integrationMode
      ? formatEditableBudgetFromTender(tender)
      : String(tender.maxBudget),
    currency: 'LKR',
    submissionDeadline: integrationMode
      ? toDateTimeLocalInputValue(tender.submissionDeadline)
      : tender.submissionDeadline,
    expectedDeliveryDate: tender.expectedDeliveryDate,
    deliveryLocation: tender.deliveryLocation,
    paymentTerms: tender.paymentTerms,
    commercialConditions: tender.commercialConditions,
    eligibilityRequirements: {
      ...tender.eligibilityRequirements,
      requiredCertifications: [
        ...tender.eligibilityRequirements.requiredCertifications,
      ],
      supportingDocuments: [
        ...tender.eligibilityRequirements.supportingDocuments,
      ],
    },
    evaluationCriteria: {
      ...tender.evaluationCriteria,
      futureWeightedScoringPreview: {
        ...tender.evaluationCriteria.futureWeightedScoringPreview,
      },
    },
  }
}

export function useTenderForm(
  initialValues: TenderFormValues,
  editingTenderId?: string,
  initialBaselineTender?: Tender,
) {
  const { activeOrganization } = useAuth()
  const integrationMode = isIntegrationMode()
  const orgName = activeOrganization?.organizationName

  const [step, setStep] = useState(1)
  const [values, setValues] = useState<TenderFormValues>(initialValues)
  const [baselineTender, setBaselineTender] = useState<Tender | undefined>(
    initialBaselineTender,
  )
  const [basicErrors, setBasicErrors] = useState<FieldErrors<BasicInfoErrorField>>({})
  const [itemsErrors, setItemsErrors] = useState<ItemsValidationResult>({
    rowErrors: {},
  })
  const [budgetErrors, setBudgetErrors] = useState<
    FieldErrors<BudgetTimelineErrorField>
  >({})
  const [eligibilityErrors, setEligibilityErrors] = useState<
    FieldErrors<EligibilityErrorField>
  >({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [conflictState, setConflictState] =
    useState<RevisionConflictState | null>(null)
  const [savedTender, setSavedTender] = useState<Tender | null>(null)

  const validateStep = (targetStep: number): boolean => {
    if (targetStep === 1) {
      const errors = validateTenderBasicInfo(values, integrationMode)
      setBasicErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 2) {
      const result = validateTenderItems(values, integrationMode)
      setItemsErrors(result)
      return (
        !result.listError && Object.keys(result.rowErrors).length === 0
      )
    }
    if (targetStep === 3) {
      const errors = validateTenderBudgetTimeline(values, integrationMode)
      setBudgetErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 4) {
      const errors = validateSupplierRequirements(values, integrationMode)
      setEligibilityErrors(errors)
      return Object.keys(errors).length === 0
    }
    return true
  }

  const goNext = () => {
    if (validateStep(step)) {
      setStep((prev) => Math.min(6, prev + 1))
    }
  }

  const goBack = () => {
    setStep((prev) => Math.max(1, prev - 1))
  }

  const applyLatestRevisionValues = () => {
    if (!conflictState) return
    setBaselineTender(conflictState.latestTender)
    setValues(tenderToFormValues(conflictState.latestTender))
    setConflictState(null)
    setSubmitError(null)
  }

  const keepEditsAgainstLatestRevision = () => {
    if (!conflictState) return
    setBaselineTender(conflictState.latestTender)
    setConflictState(null)
    setSubmitError(null)
  }

  const submitTender = async (publishNow: boolean): Promise<Tender | null> => {
    if (isSubmitting) return null

    if (integrationMode && publishNow) {
      setSubmitError(
        'Tender publication endpoint is not yet implemented in Integration Mode. Save as Draft instead.',
      )
      return null
    }

    setSubmitError(null)
    setConflictState(null)

    for (let s = 1; s <= 4; s += 1) {
      if (!validateStep(s)) {
        setStep(s)
        return null
      }
    }

    setIsSubmitting(true)
    try {
      let result: Tender
      if (editingTenderId) {
        result = await tenderAdapter.updateDraftTender(
          editingTenderId,
          values,
          baselineTender,
          orgName,
        )
        setBaselineTender(result)
        if (publishNow) {
          result = await tenderAdapter.publishDraftTender(editingTenderId)
        }
      } else {
        result = await tenderAdapter.createDraftTender(
          values,
          publishNow,
          orgName,
        )
      }
      setSavedTender(result)
      return result
    } catch (err) {
      if (
        integrationMode &&
        editingTenderId &&
        isAppApiError(err) &&
        err.details.statusCode === 409
      ) {
        try {
          const latestTender = await tenderAdapter.getTenderById(
            editingTenderId,
            orgName,
          )
          if (latestTender) {
            setConflictState({
              message:
                'This tender was modified elsewhere (revision conflict). Review the latest version before retrying; your unsaved edits have been preserved.',
              latestTender,
            })
            return null
          }
        } catch {
          // Fall back to standard error display below if reloading latest fails
        }
      }

      setSubmitError(
        extractAuthErrorMessage(err, 'Unable to save tender.'),
      )
      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  return {
    step,
    setStep,
    values,
    setValues,
    baselineTender,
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
  }
}

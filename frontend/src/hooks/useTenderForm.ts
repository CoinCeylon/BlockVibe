import { useState } from 'react'
import { createTender, publishTender, updateTender } from '../services/tenderService'
import type { FieldErrors } from '../types/auth'
import type { Tender, TenderFormValues, TenderItem } from '../types/tender'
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

export function createEmptyTenderItem(): TenderItem {
  return {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    description: '',
    quantity: 1,
    unit: 'Units',
    technicalSpecifications: '',
    minimumWarranty: '',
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
  return {
    title: tender.title,
    category: tender.category,
    organizationName: tender.organizationName,
    department: tender.department,
    description: tender.description,
    contactPerson: tender.contactPerson,
    contactEmail: tender.contactEmail,
    items: tender.items.map((item) => ({ ...item })),
    maxBudget: String(tender.maxBudget),
    currency: 'LKR',
    submissionDeadline: tender.submissionDeadline,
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
) {
  const [step, setStep] = useState(1)
  const [values, setValues] = useState<TenderFormValues>(initialValues)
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
  const [savedTender, setSavedTender] = useState<Tender | null>(null)

  const validateStep = (targetStep: number): boolean => {
    if (targetStep === 1) {
      const errors = validateTenderBasicInfo(values)
      setBasicErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 2) {
      const result = validateTenderItems(values)
      setItemsErrors(result)
      return (
        !result.listError && Object.keys(result.rowErrors).length === 0
      )
    }
    if (targetStep === 3) {
      const errors = validateTenderBudgetTimeline(values)
      setBudgetErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 4) {
      const errors = validateSupplierRequirements(values)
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

  const submitTender = async (publishNow: boolean): Promise<Tender | null> => {
    setSubmitError(null)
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
        result = await updateTender(editingTenderId, values)
        if (publishNow) {
          result = await publishTender(editingTenderId)
        }
      } else {
        result = await createTender(values, publishNow)
      }
      setSavedTender(result)
      return result
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to save tender.',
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
    savedTender,
    goNext,
    goBack,
    submitTender,
  }
}

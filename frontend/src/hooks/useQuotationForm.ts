import { useState } from 'react'
import {
  createQuotationDraft,
  submitQuotation,
  updateQuotationDraft,
} from '../services/quotationService'
import type { AuthUser, FieldErrors } from '../types/auth'
import type {
  QuotationFormValues,
  QuotationRecord,
} from '../types/quotation'
import type { SupplierProfile } from '../types/supplier'
import type { Tender } from '../types/tender'
import {
  validateDeliveryTermsStep,
  validateEligibilityStep,
  validateProductPricingStep,
  validateSupplierInfoStep,
} from '../utils/quotationValidation'
import type {
  DeliveryTermsErrorField,
  EligibilityDeclarationErrorField,
  QuotationItemRowErrors,
  SupplierInfoErrorField,
} from '../utils/quotationValidation'

export function createInitialQuotationFormValues(
  tender: Tender,
  user: AuthUser,
  profile?: SupplierProfile | null,
): QuotationFormValues {
  return {
    supplierInfo: {
      organizationName:
        profile?.organizationName ?? user.organizationName,
      registrationNumber:
        profile?.registrationNumber ?? user.registrationNumber ?? '',
      contactPerson: profile?.contactPerson ?? user.fullName,
      contactEmail: profile?.contactEmail ?? user.email,
      contactPhone: profile?.contactPhone ?? user.phone,
      businessAddress: profile?.address ?? user.organizationAddress,
    },
    items: tender.items.map((item) => ({
      tenderItemId: item.id,
      requestedItemName: item.name,
      offeredProduct: '',
      brand: '',
      model: '',
      description: item.description,
      quantity: item.quantity,
      unit: item.unit,
      unitPrice: 0,
      warrantyPeriod: item.minimumWarranty || `${tender.eligibilityRequirements.minimumWarrantyYears} years`,
      technicalSpecifications: item.technicalSpecifications,
      additionalNotes: '',
    })),
    taxRatePercent: '0',
    discountAmount: '0',
    deliveryTerms: {
      deliveryDays: tender.eligibilityRequirements.maxDeliveryDays,
      proposedDeliveryDate: tender.expectedDeliveryDate,
      deliveryMethod: 'Direct Delivery & Handover',
      warrantyDetails: `${tender.eligibilityRequirements.minimumWarrantyYears} years manufacturer warranty`,
      paymentTerms: tender.paymentTerms,
      validityDays: 30,
      additionalConditions: '',
    },
    documents: [],
    eligibilityDeclarations: {
      businessRegistrationNumber:
        profile?.registrationNumber ?? user.registrationNumber ?? '',
      yearsExperience: profile?.yearsExperience ?? 1,
      certificationsDeclared:
        tender.eligibilityRequirements.requiredCertifications.join(', '),
      offeredWarrantyYears: tender.eligibilityRequirements.minimumWarrantyYears,
      deliveryCapabilityDays: tender.eligibilityRequirements.maxDeliveryDays,
      financialEligibilityDeclaration:
        tender.eligibilityRequirements.financialEligibilityNote
          ? 'Self-declared compliant with tender threshold'
          : 'Not required for this tender',
      declarationStatus: 'Information provided',
      notes: '',
    },
  }
}

export function quotationRecordToFormValues(
  record: QuotationRecord,
): QuotationFormValues {
  return {
    supplierInfo: { ...record.supplierInfo },
    items: record.items.map((item) => ({ ...item })),
    taxRatePercent: String(record.pricing.taxRatePercent),
    discountAmount: String(record.pricing.discountAmount),
    deliveryTerms: { ...record.deliveryTerms },
    documents: record.documents.map((doc) => ({ ...doc })),
    eligibilityDeclarations: { ...record.eligibilityDeclarations },
  }
}

export function useQuotationForm(
  tender: Tender,
  user: AuthUser,
  initialValues: QuotationFormValues,
  existingDraftId?: string,
) {
  const [step, setStep] = useState(1)
  const [values, setValues] = useState<QuotationFormValues>(initialValues)
  const [supplierInfoErrors, setSupplierInfoErrors] = useState<
    FieldErrors<SupplierInfoErrorField>
  >({})
  const [itemErrors, setItemErrors] = useState<
    Record<string, QuotationItemRowErrors>
  >({})
  const [deliveryErrors, setDeliveryErrors] = useState<
    FieldErrors<DeliveryTermsErrorField>
  >({})
  const [eligibilityErrors, setEligibilityErrors] = useState<
    FieldErrors<EligibilityDeclarationErrorField>
  >({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [savedRecord, setSavedRecord] = useState<QuotationRecord | null>(null)

  const validateStep = (targetStep: number): boolean => {
    if (targetStep === 1) {
      const errors = validateSupplierInfoStep(values)
      setSupplierInfoErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 2) {
      const errors = validateProductPricingStep(values)
      setItemErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 3) {
      const errors = validateDeliveryTermsStep(values)
      setDeliveryErrors(errors)
      return Object.keys(errors).length === 0
    }
    if (targetStep === 5) {
      const errors = validateEligibilityStep(values)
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

  const saveDraft = async (): Promise<QuotationRecord | null> => {
    setSubmitError(null)
    setIsSubmitting(true)
    try {
      const result = existingDraftId
        ? await updateQuotationDraft(existingDraftId, user.id, values)
        : await createQuotationDraft(tender, user, values)
      setSavedRecord(result)
      return result
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to save quotation draft.',
      )
      return null
    } finally {
      setIsSubmitting(false)
    }
  }

  const submitFinal = async (): Promise<QuotationRecord | null> => {
    setSubmitError(null)
    for (const s of [1, 2, 3, 5]) {
      if (!validateStep(s)) {
        setStep(s)
        return null
      }
    }

    setIsSubmitting(true)
    try {
      const result = await submitQuotation(
        tender,
        user,
        values,
        existingDraftId,
      )
      setSavedRecord(result)
      return result
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit quotation.',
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
  }
}

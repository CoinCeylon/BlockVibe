import type { FieldErrors } from '../types/auth'
import type { QuotationFormValues } from '../types/quotation'
import { isValidEmail } from './validators'

export type SupplierInfoErrorField =
  | 'organizationName'
  | 'registrationNumber'
  | 'contactPerson'
  | 'contactEmail'
  | 'contactPhone'
  | 'businessAddress'

export function validateSupplierInfoStep(
  values: QuotationFormValues,
): FieldErrors<SupplierInfoErrorField> {
  const errors: FieldErrors<SupplierInfoErrorField> = {}
  const info = values.supplierInfo

  if (!info.organizationName.trim()) {
    errors.organizationName = 'Supplier organization name is required.'
  }
  if (!info.registrationNumber.trim()) {
    errors.registrationNumber = 'Business registration number is required.'
  }
  if (!info.contactPerson.trim()) {
    errors.contactPerson = 'Contact person name is required.'
  }
  if (!info.contactEmail.trim()) {
    errors.contactEmail = 'Contact email is required.'
  } else if (!isValidEmail(info.contactEmail)) {
    errors.contactEmail = 'Enter a valid email address.'
  }
  if (!info.contactPhone.trim()) {
    errors.contactPhone = 'Contact phone is required.'
  }
  if (!info.businessAddress.trim()) {
    errors.businessAddress = 'Business address is required.'
  }

  return errors
}

export interface QuotationItemRowErrors {
  offeredProduct?: string
  brand?: string
  model?: string
  quantity?: string
  unitPrice?: string
  warrantyPeriod?: string
  technicalSpecifications?: string
}

export function validateProductPricingStep(
  values: QuotationFormValues,
): Record<string, QuotationItemRowErrors> {
  const rowErrors: Record<string, QuotationItemRowErrors> = {}

  for (const item of values.items) {
    const err: QuotationItemRowErrors = {}
    if (!item.offeredProduct.trim()) {
      err.offeredProduct = 'Offered product name is required.'
    }
    if (!item.brand.trim()) {
      err.brand = 'Brand is required.'
    }
    if (!item.model.trim()) {
      err.model = 'Model is required.'
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      err.quantity = 'Quantity must be positive.'
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice <= 0) {
      err.unitPrice = 'Unit price must be greater than LKR 0.'
    }
    if (!item.warrantyPeriod.trim()) {
      err.warrantyPeriod = 'Warranty period is required.'
    }
    if (!item.technicalSpecifications.trim()) {
      err.technicalSpecifications = 'Technical specifications are required.'
    }
    if (Object.keys(err).length > 0) {
      rowErrors[item.tenderItemId] = err
    }
  }

  return rowErrors
}

export type DeliveryTermsErrorField =
  | 'deliveryDays'
  | 'proposedDeliveryDate'
  | 'deliveryMethod'
  | 'warrantyDetails'
  | 'paymentTerms'
  | 'validityDays'

export function validateDeliveryTermsStep(
  values: QuotationFormValues,
): FieldErrors<DeliveryTermsErrorField> {
  const errors: FieldErrors<DeliveryTermsErrorField> = {}
  const terms = values.deliveryTerms

  if (!Number.isFinite(terms.deliveryDays) || terms.deliveryDays <= 0) {
    errors.deliveryDays = 'Delivery duration must be at least 1 day.'
  }
  if (!terms.proposedDeliveryDate) {
    errors.proposedDeliveryDate = 'Proposed delivery date is required.'
  }
  if (!terms.deliveryMethod.trim()) {
    errors.deliveryMethod = 'Delivery method is required.'
  }
  if (!terms.warrantyDetails.trim()) {
    errors.warrantyDetails = 'Warranty details are required.'
  }
  if (!terms.paymentTerms.trim()) {
    errors.paymentTerms = 'Payment terms acknowledgement is required.'
  }
  if (!Number.isFinite(terms.validityDays) || terms.validityDays < 7) {
    errors.validityDays = 'Quotation validity must be at least 7 days.'
  }

  return errors
}

export type EligibilityDeclarationErrorField =
  | 'businessRegistrationNumber'
  | 'yearsExperience'
  | 'offeredWarrantyYears'
  | 'deliveryCapabilityDays'

export function validateEligibilityStep(
  values: QuotationFormValues,
): FieldErrors<EligibilityDeclarationErrorField> {
  const errors: FieldErrors<EligibilityDeclarationErrorField> = {}
  const dec = values.eligibilityDeclarations

  if (!dec.businessRegistrationNumber.trim()) {
    errors.businessRegistrationNumber =
      'Business registration number declaration is required.'
  }
  if (!Number.isFinite(dec.yearsExperience) || dec.yearsExperience < 0) {
    errors.yearsExperience = 'Years of experience cannot be negative.'
  }
  if (
    !Number.isFinite(dec.offeredWarrantyYears) ||
    dec.offeredWarrantyYears < 0
  ) {
    errors.offeredWarrantyYears = 'Offered warranty years cannot be negative.'
  }
  if (
    !Number.isFinite(dec.deliveryCapabilityDays) ||
    dec.deliveryCapabilityDays <= 0
  ) {
    errors.deliveryCapabilityDays =
      'Delivery capability must be at least 1 day.'
  }

  return errors
}

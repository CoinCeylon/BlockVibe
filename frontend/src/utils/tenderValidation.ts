import type { FieldErrors } from '../types/auth'
import type { TenderFormValues } from '../types/tender'
import { isValidEmail } from './validators'

export type BasicInfoErrorField =
  | 'title'
  | 'category'
  | 'organizationName'
  | 'department'
  | 'description'
  | 'contactPerson'
  | 'contactEmail'

export function validateTenderBasicInfo(
  values: TenderFormValues,
): FieldErrors<BasicInfoErrorField> {
  const errors: FieldErrors<BasicInfoErrorField> = {}

  if (!values.title.trim()) {
    errors.title = 'Tender title is required.'
  } else if (values.title.trim().length < 5) {
    errors.title = 'Enter a descriptive tender title (at least 5 characters).'
  }

  if (!values.category) {
    errors.category = 'Select a procurement category.'
  }

  if (!values.organizationName.trim()) {
    errors.organizationName = 'Organization name is required.'
  }

  if (!values.department.trim()) {
    errors.department = 'Department or unit name is required.'
  }

  if (!values.description.trim()) {
    errors.description = 'Tender description is required.'
  } else if (values.description.trim().length < 15) {
    errors.description = 'Provide a clearer scope description (at least 15 characters).'
  }

  if (!values.contactPerson.trim()) {
    errors.contactPerson = 'Contact person name is required.'
  }

  if (!values.contactEmail.trim()) {
    errors.contactEmail = 'Contact email is required.'
  } else if (!isValidEmail(values.contactEmail)) {
    errors.contactEmail = 'Enter a valid contact email address.'
  }

  return errors
}

export interface ItemRowErrors {
  name?: string
  description?: string
  quantity?: string
  unit?: string
  technicalSpecifications?: string
}

export interface ItemsValidationResult {
  listError?: string
  rowErrors: Record<string, ItemRowErrors>
}

export function validateTenderItems(
  values: TenderFormValues,
): ItemsValidationResult {
  const rowErrors: Record<string, ItemRowErrors> = {}

  if (values.items.length === 0) {
    return {
      listError: 'Add at least one requested product or service item.',
      rowErrors,
    }
  }

  for (const item of values.items) {
    const errors: ItemRowErrors = {}
    if (!item.name.trim()) {
      errors.name = 'Item name is required.'
    }
    if (!item.description.trim()) {
      errors.description = 'Item description is required.'
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      errors.quantity = 'Quantity must be greater than 0.'
    }
    if (!item.unit.trim()) {
      errors.unit = 'Unit is required.'
    }
    if (!item.technicalSpecifications.trim()) {
      errors.technicalSpecifications = 'Technical specifications are required.'
    }

    if (Object.keys(errors).length > 0) {
      rowErrors[item.id] = errors
    }
  }

  return { rowErrors }
}

export type BudgetTimelineErrorField =
  | 'maxBudget'
  | 'submissionDeadline'
  | 'expectedDeliveryDate'
  | 'deliveryLocation'
  | 'paymentTerms'

export function validateTenderBudgetTimeline(
  values: TenderFormValues,
): FieldErrors<BudgetTimelineErrorField> {
  const errors: FieldErrors<BudgetTimelineErrorField> = {}

  const parsedBudget = Number(values.maxBudget)
  if (!values.maxBudget.trim() || !Number.isFinite(parsedBudget) || parsedBudget <= 0) {
    errors.maxBudget = 'Maximum budget must be a positive amount in LKR.'
  }

  if (!values.submissionDeadline) {
    errors.submissionDeadline = 'Quotation submission deadline is required.'
  }

  if (!values.expectedDeliveryDate) {
    errors.expectedDeliveryDate = 'Expected delivery date is required.'
  }

  if (values.submissionDeadline && values.expectedDeliveryDate) {
    const deadlineMs = new Date(values.submissionDeadline).getTime()
    const deliveryMs = new Date(values.expectedDeliveryDate).getTime()
    if (
      !Number.isNaN(deadlineMs) &&
      !Number.isNaN(deliveryMs) &&
      deliveryMs <= deadlineMs
    ) {
      errors.expectedDeliveryDate =
        'Expected delivery date must be after the quotation submission deadline.'
    }
  }

  if (!values.deliveryLocation.trim()) {
    errors.deliveryLocation = 'Delivery location is required.'
  }

  if (!values.paymentTerms.trim()) {
    errors.paymentTerms = 'Payment terms are required.'
  }

  return errors
}

export type EligibilityErrorField =
  | 'minimumYearsExperience'
  | 'minimumWarrantyYears'
  | 'maxDeliveryDays'

export function validateSupplierRequirements(
  values: TenderFormValues,
): FieldErrors<EligibilityErrorField> {
  const errors: FieldErrors<EligibilityErrorField> = {}
  const req = values.eligibilityRequirements

  if (!Number.isFinite(req.minimumYearsExperience) || req.minimumYearsExperience < 0) {
    errors.minimumYearsExperience = 'Years of experience cannot be negative.'
  }
  if (!Number.isFinite(req.minimumWarrantyYears) || req.minimumWarrantyYears < 0) {
    errors.minimumWarrantyYears = 'Minimum warranty years cannot be negative.'
  }
  if (!Number.isFinite(req.maxDeliveryDays) || req.maxDeliveryDays <= 0) {
    errors.maxDeliveryDays = 'Maximum delivery duration must be at least 1 day.'
  }

  return errors
}

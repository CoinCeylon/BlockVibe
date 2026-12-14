import type { FieldErrors } from '../types/auth'
import type { TenderFormValues } from '../types/tender'
import { validateRupeesInput } from './money'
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
  integrationMode = false,
): FieldErrors<BasicInfoErrorField> {
  const errors: FieldErrors<BasicInfoErrorField> = {}

  if (!values.title.trim()) {
    errors.title = 'Tender title is required.'
  } else if (values.title.trim().length < 3) {
    errors.title = 'Enter a descriptive tender title (at least 3 characters).'
  } else if (values.title.trim().length > 250) {
    errors.title = 'Tender title cannot exceed 250 characters.'
  }

  if (!values.category) {
    errors.category = 'Select a procurement category.'
  }

  if (!values.description.trim()) {
    errors.description = 'Tender description is required.'
  } else if (values.description.trim().length < (integrationMode ? 3 : 15)) {
    errors.description = integrationMode
      ? 'Tender description must be at least 3 characters.'
      : 'Provide a clearer scope description (at least 15 characters).'
  }

  if (!integrationMode) {
    if (!values.organizationName.trim()) {
      errors.organizationName = 'Organization name is required.'
    }
    if (!values.department.trim()) {
      errors.department = 'Department or unit name is required.'
    }
    if (!values.contactPerson.trim()) {
      errors.contactPerson = 'Contact person name is required.'
    }
    if (!values.contactEmail.trim()) {
      errors.contactEmail = 'Contact email is required.'
    } else if (!isValidEmail(values.contactEmail)) {
      errors.contactEmail = 'Enter a valid contact email address.'
    }
  }

  return errors
}

export interface ItemRowErrors {
  name?: string
  description?: string
  quantity?: string
  unit?: string
  technicalSpecifications?: string
  minimumWarranty?: string
}

export interface ItemsValidationResult {
  listError?: string
  rowErrors: Record<string, ItemRowErrors>
}

export function validateTenderItems(
  values: TenderFormValues,
  integrationMode = false,
): ItemsValidationResult {
  const rowErrors: Record<string, ItemRowErrors> = {}

  if (values.items.length === 0) {
    return {
      listError: 'Add at least one requested product or service item.',
      rowErrors,
    }
  }

  if (integrationMode && values.items.length > 100) {
    return {
      listError: 'Tender cannot include more than 100 items.',
      rowErrors,
    }
  }

  for (const item of values.items) {
    const errors: ItemRowErrors = {}
    const trimmedName = item.name.trim()
    if (!trimmedName) {
      errors.name = 'Item name is required.'
    } else if (integrationMode && trimmedName.length < 2) {
      errors.name = 'Item name must be at least 2 characters.'
    } else if (trimmedName.length > 200) {
      errors.name = 'Item name cannot exceed 200 characters.'
    }

    if (!integrationMode && !item.description.trim()) {
      errors.description = 'Item description is required.'
    } else if (item.description.trim().length > 2000) {
      errors.description = 'Item description cannot exceed 2000 characters.'
    }

    if (
      !Number.isFinite(item.quantity) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 1_000_000
    ) {
      errors.quantity = 'Quantity must be an integer between 1 and 1,000,000.'
    }

    if (!item.unit.trim()) {
      errors.unit = 'Unit is required.'
    } else if (item.unit.trim().length > 30) {
      errors.unit = 'Unit cannot exceed 30 characters.'
    }

    if (!integrationMode && !item.technicalSpecifications.trim()) {
      errors.technicalSpecifications = 'Technical specifications are required.'
    }

    if (
      typeof item.minWarrantyMonths === 'number' &&
      (item.minWarrantyMonths < 0 ||
        item.minWarrantyMonths > 120 ||
        !Number.isInteger(item.minWarrantyMonths))
    ) {
      errors.minimumWarranty = 'Warranty must be an integer between 0 and 120 months.'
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
  integrationMode = false,
): FieldErrors<BudgetTimelineErrorField> {
  const errors: FieldErrors<BudgetTimelineErrorField> = {}

  const moneyError = validateRupeesInput(values.maxBudget)
  if (moneyError) {
    errors.maxBudget = moneyError
  }

  if (!values.submissionDeadline) {
    errors.submissionDeadline = 'Quotation submission deadline is required.'
  } else if (integrationMode) {
    const deadlineMs = new Date(values.submissionDeadline).getTime()
    if (Number.isNaN(deadlineMs)) {
      errors.submissionDeadline = 'Enter a valid submission deadline.'
    } else if (deadlineMs <= Date.now()) {
      errors.submissionDeadline =
        'Submission deadline must be in the future (timezone-aware).'
    }
  }

  if (!integrationMode) {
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
  }

  return errors
}

export type EligibilityErrorField =
  | 'minimumYearsExperience'
  | 'minimumWarrantyYears'
  | 'maxDeliveryDays'

export function validateSupplierRequirements(
  values: TenderFormValues,
  integrationMode = false,
): FieldErrors<EligibilityErrorField> {
  const errors: FieldErrors<EligibilityErrorField> = {}
  const req = values.eligibilityRequirements

  if (!Number.isFinite(req.minimumYearsExperience) || req.minimumYearsExperience < 0) {
    errors.minimumYearsExperience = 'Years of experience cannot be negative.'
  }
  if (!Number.isFinite(req.minimumWarrantyYears) || req.minimumWarrantyYears < 0) {
    errors.minimumWarrantyYears = 'Minimum warranty years cannot be negative.'
  } else if (integrationMode && Math.round(req.minimumWarrantyYears * 12) > 120) {
    errors.minimumWarrantyYears =
      'Minimum warranty cannot exceed 10 years (120 months backend limit).'
  }

  if (integrationMode) {
    if (
      req.maxDeliveryDays !== 0 &&
      (!Number.isInteger(req.maxDeliveryDays) ||
        req.maxDeliveryDays < 1 ||
        req.maxDeliveryDays > 3650)
    ) {
      errors.maxDeliveryDays =
        'Delivery duration must be between 1 and 3650 days (or 0 to leave optional).'
    }
  } else if (!Number.isFinite(req.maxDeliveryDays) || req.maxDeliveryDays <= 0) {
    errors.maxDeliveryDays = 'Maximum delivery duration must be at least 1 day.'
  }

  return errors
}

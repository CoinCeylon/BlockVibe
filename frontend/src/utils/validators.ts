import type {
  FieldErrors,
  LoginCredentials,
  RegistrationDraft,
} from '../types/auth'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim())
}

export type LoginField = 'email' | 'password'

export function validateLoginForm(
  credentials: LoginCredentials,
): FieldErrors<LoginField> {
  const errors: FieldErrors<LoginField> = {}

  if (!credentials.email.trim()) {
    errors.email = 'Email address is required.'
  } else if (!isValidEmail(credentials.email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!credentials.password) {
    errors.password = 'Password is required.'
  } else if (credentials.password.length < 6) {
    errors.password = 'Password must be at least 6 characters.'
  }

  return errors
}

export type PersonalInfoField =
  | 'fullName'
  | 'email'
  | 'phone'
  | 'password'
  | 'confirmPassword'

export function validatePersonalInfo(
  draft: RegistrationDraft,
): FieldErrors<PersonalInfoField> {
  const errors: FieldErrors<PersonalInfoField> = {}

  if (!draft.fullName.trim()) {
    errors.fullName = 'Full name is required.'
  } else if (draft.fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.'
  }

  if (!draft.email.trim()) {
    errors.email = 'Work email is required.'
  } else if (!isValidEmail(draft.email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!draft.phone.trim()) {
    errors.phone = 'Phone number is required.'
  } else if (draft.phone.replace(/[^\d]/g, '').length < 7) {
    errors.phone = 'Enter a valid phone number with at least 7 digits.'
  }

  if (!draft.password) {
    errors.password = 'Password is required.'
  } else if (draft.password.length < 8) {
    errors.password = 'Use at least 8 characters for your demo password.'
  }

  if (!draft.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.'
  } else if (draft.password !== draft.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  return errors
}

export type OrganizationInfoField =
  | 'organizationName'
  | 'organizationType'
  | 'registrationNumber'
  | 'country'
  | 'organizationAddress'

export function validateOrganizationInfo(
  draft: RegistrationDraft,
): FieldErrors<OrganizationInfoField> {
  const errors: FieldErrors<OrganizationInfoField> = {}

  if (!draft.organizationName.trim()) {
    errors.organizationName = 'Organization name is required.'
  }

  if (!draft.organizationType.trim()) {
    errors.organizationType = 'Select an organization type.'
  }

  if (draft.role === 'supplier' && !draft.registrationNumber.trim()) {
    errors.registrationNumber =
      'Business registration number is required for supplier accounts.'
  }

  if (!draft.country.trim()) {
    errors.country = 'Select a country.'
  }

  if (!draft.organizationAddress.trim()) {
    errors.organizationAddress = 'Organization address is required.'
  }

  return errors
}

export type ReviewField = 'acceptedTerms' | 'acceptedPrivacy'

export function validateRegistrationReview(
  draft: RegistrationDraft,
): FieldErrors<ReviewField> {
  const errors: FieldErrors<ReviewField> = {}

  if (!draft.acceptedTerms) {
    errors.acceptedTerms = 'Please acknowledge the demo terms and conditions.'
  }

  if (!draft.acceptedPrivacy) {
    errors.acceptedPrivacy = 'Please acknowledge the privacy notice.'
  }

  return errors
}

export type IntegrationRegistrationField =
  | 'email'
  | 'password'
  | 'confirmPassword'
  | 'acceptedTerms'
  | 'acceptedPrivacy'

export function validateIntegrationRegistration(input: {
  email: string
  password: string
  confirmPassword: string
  acceptedTerms: boolean
  acceptedPrivacy: boolean
}): FieldErrors<IntegrationRegistrationField> {
  const errors: FieldErrors<IntegrationRegistrationField> = {}

  if (!input.email.trim()) {
    errors.email = 'Work email is required.'
  } else if (!isValidEmail(input.email)) {
    errors.email = 'Enter a valid email address.'
  }

  if (!input.password) {
    errors.password = 'Password is required.'
  } else if (input.password.length < 12) {
    errors.password = 'Password must be at least 12 characters.'
  }

  if (!input.confirmPassword) {
    errors.confirmPassword = 'Confirm your password.'
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.'
  }

  if (!input.acceptedTerms) {
    errors.acceptedTerms = 'Please accept the platform terms.'
  }

  if (!input.acceptedPrivacy) {
    errors.acceptedPrivacy = 'Please accept the privacy notice.'
  }

  return errors
}

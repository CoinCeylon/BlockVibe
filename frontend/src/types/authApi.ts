export type BackendRole = 'buyer' | 'supplier' | 'auditor'

export type OnboardingOrganizationType = 'buyer' | 'supplier'

export interface AuthRegisterRequest {
  email: string
  password: string
}

export interface AuthRegisterResponse {
  message: string
}

export interface AuthLoginRequest {
  email: string
  password: string
}

export interface AuthTokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in: number
}

export interface AuthRefreshRequest {
  refresh_token: string
}

export interface AuthProfileDto {
  full_name: string | null
  phone: string | null
  avatar_url: string | null
}

export interface AuthMembershipDto {
  organization_id: string
  organization_name: string
  organization_type: string
  role: BackendRole
}

export interface AuthMeResponse {
  user_id: string
  email: string
  profile: AuthProfileDto | null
  memberships: AuthMembershipDto[]
  onboarding_required: boolean
}

export interface AuthOnboardingRequest {
  full_name: string
  organization_name: string
  organization_type: OnboardingOrganizationType
  phone: string | null
  registration_number: string | null
}

export interface AuthOnboardingResponse {
  user_id: string
  organization_id: string
  organization_name: string
  role: BackendRole
  onboarding_required: boolean
}

export interface AuthContextResponse {
  user_id: string
  organization_id: string
  organization_name: string
  organization_type: string
  role: BackendRole
}

export interface AuthProfileUpdateRequest {
  full_name?: string
  phone?: string | null
}

export interface AuthProfileUpdateResponse {
  user_id: string
  full_name: string | null
  phone: string | null
  avatar_url: string | null
}

export interface FastApiValidationDetailItem {
  loc?: Array<string | number>
  msg?: string
  type?: string
}

export interface AuthApiErrorResponse {
  detail?: string | FastApiValidationDetailItem[]
  message?: string
}

export interface RegistrationSubmitResult {
  requiresEmailConfirmation: boolean
  message: string
  user: null | import('./auth').AuthUser
}

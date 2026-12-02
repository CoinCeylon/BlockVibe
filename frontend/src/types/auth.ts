import type {
  AuthOnboardingRequest,
  AuthProfileUpdateRequest,
  RegistrationSubmitResult,
} from './authApi'
import type { UserRole } from './common'

export interface VerifiedOrganizationMembership {
  organizationId: string
  organizationName: string
  organizationType: string
  role: UserRole
}

export interface AuthUser {
  id: string
  fullName: string
  email: string
  phone: string
  avatarUrl?: string | null
  role: UserRole
  organizationId?: string | null
  organizationName: string
  organizationType: string
  registrationNumber?: string
  country: string
  organizationAddress: string
  isDemoAccount: boolean
  onboardingRequired?: boolean
  memberships?: VerifiedOrganizationMembership[]
  activeOrganization?: VerifiedOrganizationMembership | null
  createdAt: string
}

export interface DemoAccountPreset {
  role: UserRole
  title: string
  description: string
  email: string
  demoPasswordHint: string
  organizationName: string
}

export interface LoginCredentials {
  email: string
  password: string
  rememberDemoEmail: boolean
}

export interface RegistrationDraft {
  role: UserRole | ''
  fullName: string
  email: string
  phone: string
  password: string
  confirmPassword: string
  organizationName: string
  organizationType: string
  registrationNumber: string
  country: string
  organizationAddress: string
  acceptedTerms: boolean
  acceptedPrivacy: boolean
}

export type FieldErrors<T extends string> = Partial<Record<T, string>>

export interface AuthContextValue {
  user: AuthUser | null
  isAuthenticated: boolean
  isLoading: boolean
  rememberedDemoEmail: string
  activeOrganization: VerifiedOrganizationMembership | null
  memberships: VerifiedOrganizationMembership[]
  onboardingRequired: boolean
  login: (credentials: LoginCredentials) => Promise<AuthUser>
  loginAsDemoRole: (role: UserRole, email?: string) => Promise<AuthUser>
  register: (draft: RegistrationDraft) => Promise<RegistrationSubmitResult>
  completeOnboarding: (payload: AuthOnboardingRequest) => Promise<AuthUser>
  selectOrganization: (
    organizationId: string,
  ) => Promise<VerifiedOrganizationMembership>
  refreshCurrentUser: () => Promise<AuthUser>
  updateProfile: (payload: AuthProfileUpdateRequest) => Promise<AuthUser>
  logout: () => Promise<{ serverLogoutError: string | null }>
}

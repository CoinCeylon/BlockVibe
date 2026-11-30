import type { UserRole } from './common'

export interface AuthUser {
  id: string
  fullName: string
  email: string
  phone: string
  role: UserRole
  organizationName: string
  organizationType: string
  registrationNumber?: string
  country: string
  organizationAddress: string
  isDemoAccount: boolean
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
  login: (credentials: LoginCredentials) => Promise<AuthUser>
  loginAsDemoRole: (role: UserRole, email?: string) => Promise<AuthUser>
  register: (draft: RegistrationDraft) => Promise<AuthUser>
  logout: () => void
}

import type { AuthUser, VerifiedOrganizationMembership } from '../types/auth'
import type {
  AuthContextResponse,
  AuthLoginRequest,
  AuthMembershipDto,
  AuthMeResponse,
  AuthOnboardingRequest,
  AuthProfileUpdateRequest,
  AuthRegisterRequest,
  BackendRole,
  OnboardingOrganizationType,
} from '../types/authApi'
import type { UserRole } from '../types/common'

const ALLOWED_BACKEND_ROLES: readonly BackendRole[] = [
  'buyer',
  'supplier',
  'auditor',
]

export function mapBackendRole(role: string | null | undefined): UserRole {
  if (role && ALLOWED_BACKEND_ROLES.includes(role as BackendRole)) {
    return role as UserRole
  }
  throw new Error(`Unsupported backend role "${String(role)}".`)
}

export function mapRegisterRequest(
  email: string,
  password: string,
): AuthRegisterRequest {
  return {
    email: email.trim().toLowerCase(),
    password,
  }
}

export function mapLoginRequest(
  email: string,
  password: string,
): AuthLoginRequest {
  return {
    email: email.trim(),
    password,
  }
}

export function mapMembershipDto(
  dto: AuthMembershipDto,
): VerifiedOrganizationMembership {
  return {
    organizationId: dto.organization_id,
    organizationName: dto.organization_name,
    organizationType: dto.organization_type,
    role: mapBackendRole(dto.role),
  }
}

export function mapAuthContextToMembership(
  ctx: AuthContextResponse,
): VerifiedOrganizationMembership {
  return {
    organizationId: ctx.organization_id,
    organizationName: ctx.organization_name,
    organizationType: ctx.organization_type,
    role: mapBackendRole(ctx.role),
  }
}

export function selectVerifiedMembership(
  memberships: VerifiedOrganizationMembership[],
  requestedOrganizationId?: string | null,
): VerifiedOrganizationMembership | null {
  if (memberships.length === 0) return null
  if (requestedOrganizationId) {
    const matched = memberships.find(
      (m) => m.organizationId === requestedOrganizationId,
    )
    if (matched) return matched
  }
  return memberships[0]
}

/**
 * Maps GET /auth/me + verified GET /auth/context into frontend AuthUser.
 * Never fabricates missing profile names, phone numbers, or organization records.
 */
export function mapAuthMeToUser(
  me: AuthMeResponse,
  activeContext?: AuthContextResponse | null,
): AuthUser {
  const memberships = Array.isArray(me.memberships)
    ? me.memberships.map(mapMembershipDto)
    : []

  const contextMembership = activeContext
    ? mapAuthContextToMembership(activeContext)
    : null

  const activeOrganization = contextMembership
    ? selectVerifiedMembership(memberships, contextMembership.organizationId) ??
      contextMembership
    : selectVerifiedMembership(memberships)

  // Derive portal role strictly from verified backend membership/context.
  // Users who still require onboarding have no membership yet and are gated to /onboarding.
  const verifiedRole: UserRole = activeOrganization?.role ?? 'buyer'

  const emailLocalPart = me.email.includes('@')
    ? me.email.split('@')[0]
    : me.email

  return {
    id: me.user_id,
    fullName: me.profile?.full_name?.trim() || emailLocalPart,
    email: me.email,
    phone: me.profile?.phone ?? '',
    avatarUrl: me.profile?.avatar_url ?? null,
    role: verifiedRole,
    organizationId: activeOrganization?.organizationId ?? null,
    organizationName:
      activeOrganization?.organizationName ??
      (me.onboarding_required ? 'Onboarding Required' : ''),
    organizationType: activeOrganization?.organizationType ?? '',
    registrationNumber: undefined,
    country: '',
    organizationAddress: '',
    isDemoAccount: false,
    onboardingRequired: Boolean(me.onboarding_required),
    memberships,
    activeOrganization,
    createdAt: '',
  }
}

export function mapOnboardingRequest(input: {
  fullName: string
  organizationName: string
  organizationType: OnboardingOrganizationType
  phone?: string | null
  registrationNumber?: string | null
}): AuthOnboardingRequest {
  if (
    input.organizationType !== 'buyer' &&
    input.organizationType !== 'supplier'
  ) {
    throw new Error(
      'Onboarding supports only buyer and supplier organization types.',
    )
  }

  const trimmedPhone = input.phone?.trim() ?? ''
  const trimmedReg = input.registrationNumber?.trim() ?? ''

  return {
    full_name: input.fullName.trim(),
    organization_name: input.organizationName.trim(),
    organization_type: input.organizationType,
    phone: trimmedPhone.length > 0 ? trimmedPhone : null,
    registration_number: trimmedReg.length > 0 ? trimmedReg : null,
  }
}

export function mapProfileUpdateRequest(input: {
  fullName?: string
  phone?: string | null
}): AuthProfileUpdateRequest {
  const payload: AuthProfileUpdateRequest = {}

  if (input.fullName !== undefined) {
    const trimmedName = input.fullName.trim()
    if (!trimmedName) {
      throw new Error('Full name cannot be empty or null.')
    }
    payload.full_name = trimmedName
  }

  if (input.phone !== undefined) {
    const trimmedPhone = input.phone === null ? '' : input.phone.trim()
    payload.phone = trimmedPhone.length > 0 ? trimmedPhone : null
  }

  if (payload.full_name === undefined && payload.phone === undefined) {
    throw new Error(
      'Provide at least one field (full name or phone) to update.',
    )
  }

  return payload
}

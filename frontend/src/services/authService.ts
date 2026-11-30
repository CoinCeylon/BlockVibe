import {
  ALL_DEMO_ACCOUNTS,
  DEMO_ACCOUNT_PASSWORD,
  DEMO_USERS,
} from '../data/mockUsers'
import type { AuthUser, LoginCredentials, RegistrationDraft } from '../types/auth'
import type { UserRole } from '../types/common'
import { isValidEmail } from '../utils/validators'

const SESSION_USER_KEY = 'fairtender_demo_session_user'
const REMEMBERED_EMAIL_KEY = 'fairtender_demo_remembered_email'

interface InMemoryRegisteredRecord {
  user: AuthUser
  password: string
}

/**
 * In-memory registry for accounts created during the active browser session.
 * Passwords are never written to localStorage or sessionStorage.
 */
const inMemoryRegisteredUsers = new Map<string, InMemoryRegisteredRecord>()

function simulateNetworkDelay(ms = 320): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

function persistDemoSessionUser(user: AuthUser): void {
  try {
    window.sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(user))
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function getStoredDemoSession(): AuthUser | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_USER_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Partial<AuthUser>
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      typeof parsed.email === 'string' &&
      (parsed.role === 'buyer' ||
        parsed.role === 'supplier' ||
        parsed.role === 'auditor')
    ) {
      return parsed as AuthUser
    }
    return null
  } catch {
    return null
  }
}

export function getRememberedDemoEmail(): string {
  try {
    const stored = window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? ''
    if (!stored || !isValidEmail(stored)) {
      if (stored) {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      }
      return ''
    }
    return stored.trim()
  } catch {
    return ''
  }
}

export function updateRememberedDemoEmail(email: string, remember: boolean): void {
  try {
    const trimmed = email.trim()
    if (remember && trimmed && isValidEmail(trimmed)) {
      window.localStorage.setItem(REMEMBERED_EMAIL_KEY, trimmed)
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY)
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function signInWithDemoCredentials(
  credentials: LoginCredentials,
): Promise<AuthUser> {
  await simulateNetworkDelay()

  const normalizedEmail = credentials.email.trim().toLowerCase()

  updateRememberedDemoEmail(credentials.email, credentials.rememberDemoEmail)

  const matchedPreset = ALL_DEMO_ACCOUNTS.find(
    (demoUser) => demoUser.email.toLowerCase() === normalizedEmail,
  )

  if (matchedPreset) {
    if (credentials.password !== DEMO_ACCOUNT_PASSWORD) {
      throw new Error(
        `Invalid demo password. Use "${DEMO_ACCOUNT_PASSWORD}" or choose a one-click Demo Login option below.`,
      )
    }
    persistDemoSessionUser(matchedPreset)
    return matchedPreset
  }

  const registeredRecord = inMemoryRegisteredUsers.get(normalizedEmail)
  if (registeredRecord && registeredRecord.password === credentials.password) {
    persistDemoSessionUser(registeredRecord.user)
    return registeredRecord.user
  }

  throw new Error(
    'No matching demo account found for that email and password. Try one of the demo role accounts below or create a new demo account.',
  )
}

export async function signInAsDemoRole(
  role: UserRole,
  email?: string,
): Promise<AuthUser> {
  await simulateNetworkDelay(240)
  const normalizedEmail = email?.trim().toLowerCase()
  const matchedAccount = normalizedEmail
    ? ALL_DEMO_ACCOUNTS.find(
        (account) =>
          account.role === role &&
          account.email.toLowerCase() === normalizedEmail,
      )
    : undefined
  const demoUser = matchedAccount ?? DEMO_USERS[role]
  persistDemoSessionUser(demoUser)
  return demoUser
}

export async function registerDemoAccount(
  draft: RegistrationDraft,
): Promise<AuthUser> {
  await simulateNetworkDelay(380)

  if (!draft.role) {
    throw new Error('Select an account type before completing registration.')
  }

  const normalizedEmail = draft.email.trim().toLowerCase()
  const collidesWithPreset = ALL_DEMO_ACCOUNTS.some(
    (demoUser) => demoUser.email.toLowerCase() === normalizedEmail,
  )

  if (collidesWithPreset || inMemoryRegisteredUsers.has(normalizedEmail)) {
    throw new Error(
      'An account with this email already exists in the current demo session.',
    )
  }

  const createdUser: AuthUser = {
    id: `demo-${draft.role}-${Date.now()}`,
    fullName: draft.fullName.trim(),
    email: normalizedEmail,
    phone: draft.phone.trim(),
    role: draft.role,
    organizationName: draft.organizationName.trim(),
    organizationType: draft.organizationType,
    registrationNumber: draft.registrationNumber.trim() || undefined,
    country: draft.country,
    organizationAddress: draft.organizationAddress.trim(),
    isDemoAccount: true,
    createdAt: new Date().toISOString(),
  }

  inMemoryRegisteredUsers.set(normalizedEmail, {
    user: createdUser,
    password: draft.password,
  })
  persistDemoSessionUser(createdUser)

  return createdUser
}

export function clearDemoSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_USER_KEY)
  } catch {
    // Ignore storage errors
  }
}

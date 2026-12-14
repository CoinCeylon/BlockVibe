import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { isDemoMode } from '../config/featureFlags'
import { authAdapter } from '../services/adapters/authAdapter'
import {
  registerTokenRefreshHandler,
  registerUnauthorizedHandler,
} from '../services/api/apiClient'
import { authSession } from '../services/api/authSession'
import { getRememberedDemoEmail } from '../services/authService'
import type {
  AuthUser,
  LoginCredentials,
  RegistrationDraft,
  VerifiedOrganizationMembership,
} from '../types/auth'
import type {
  AuthOnboardingRequest,
  AuthProfileUpdateRequest,
  RegistrationSubmitResult,
} from '../types/authApi'
import type { UserRole } from '../types/common'
import { AuthContext } from './AuthContext'

export interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(() =>
    authAdapter.getActiveSession(),
  )
  const [rememberedDemoEmail, setRememberedDemoEmail] = useState<string>(() =>
    isDemoMode() ? getRememberedDemoEmail() : '',
  )
  const [isLoading, setIsLoading] = useState(false)
  const userRef = useRef<AuthUser | null>(user)

  useEffect(() => {
    userRef.current = user
  }, [user])

  const resetReactSessionState = useCallback(() => {
    setUser(null)
  }, [])

  const logout = useCallback(async () => {
    setUser(null)
    return authAdapter.logout()
  }, [])

  useEffect(() => {
    registerTokenRefreshHandler(() => authAdapter.refreshTokens())
    registerUnauthorizedHandler(resetReactSessionState)
    const unsubscribeClear = authSession.subscribeSessionCleared(
      resetReactSessionState,
    )
    return () => {
      registerTokenRefreshHandler(null)
      registerUnauthorizedHandler(null)
      unsubscribeClear()
    }
  }, [resetReactSessionState])

  const login = useCallback(async (credentials: LoginCredentials) => {
    setIsLoading(true)
    try {
      const authenticatedUser = await authAdapter.login(credentials)
      setUser(authenticatedUser)
      if (isDemoMode()) {
        setRememberedDemoEmail(
          credentials.rememberDemoEmail ? credentials.email.trim() : '',
        )
      }
      return authenticatedUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loginAsDemoRole = useCallback(async (role: UserRole, email?: string) => {
    setIsLoading(true)
    try {
      const authenticatedUser = await authAdapter.loginAsDemoRole(role, email)
      setUser(authenticatedUser)
      return authenticatedUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const register = useCallback(
    async (draft: RegistrationDraft): Promise<RegistrationSubmitResult> => {
      setIsLoading(true)
      try {
        const result = await authAdapter.register(draft)
        if (result.user) {
          setUser(result.user)
        }
        return result
      } finally {
        setIsLoading(false)
      }
    },
    [],
  )

  const completeOnboarding = useCallback(
    async (payload: AuthOnboardingRequest): Promise<AuthUser> => {
      setIsLoading(true)
      try {
        const updatedUser = await authAdapter.completeOnboarding(payload)
        setUser(updatedUser)
        return updatedUser
      } finally {
        setIsLoading(false)
      }
    },
    [],
  )

  const refreshCurrentUser = useCallback(async (): Promise<AuthUser> => {
    const activeOrgId = userRef.current?.activeOrganization?.organizationId ?? null
    const refreshedUser = await authAdapter.refreshCurrentUser(activeOrgId)
    setUser(refreshedUser)
    return refreshedUser
  }, [])

  const selectOrganization = useCallback(
    async (organizationId: string): Promise<VerifiedOrganizationMembership> => {
      const current = userRef.current
      if (!current) {
        throw new Error('Authentication required before switching organizations.')
      }

      const verifiedMemberships = current.memberships ?? []
      const verifiedOrg = await authAdapter.selectOrganization(
        organizationId,
        verifiedMemberships,
      )

      setUser((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          role: verifiedOrg.role,
          organizationId: verifiedOrg.organizationId,
          organizationName: verifiedOrg.organizationName,
          organizationType: verifiedOrg.organizationType,
          activeOrganization: verifiedOrg,
        }
      })

      return verifiedOrg
    },
    [],
  )

  const updateProfile = useCallback(
    async (payload: AuthProfileUpdateRequest): Promise<AuthUser> => {
      const current = userRef.current
      if (!current) {
        throw new Error('Sign in before updating your profile.')
      }
      const updatedUser = await authAdapter.updateProfile(payload, current)
      setUser(updatedUser)
      return updatedUser
    },
    [],
  )

  const memberships = useMemo(() => user?.memberships ?? [], [user])
  const activeOrganization = user?.activeOrganization ?? null
  const onboardingRequired = Boolean(user?.onboardingRequired)

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      rememberedDemoEmail,
      activeOrganization,
      memberships,
      onboardingRequired,
      login,
      loginAsDemoRole,
      register,
      completeOnboarding,
      selectOrganization,
      refreshCurrentUser,
      updateProfile,
      logout,
    }),
    [
      user,
      isLoading,
      rememberedDemoEmail,
      activeOrganization,
      memberships,
      onboardingRequired,
      login,
      loginAsDemoRole,
      register,
      completeOnboarding,
      selectOrganization,
      refreshCurrentUser,
      updateProfile,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

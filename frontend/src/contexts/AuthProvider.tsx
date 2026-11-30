import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { isDemoMode } from '../config/featureFlags'
import { authAdapter } from '../services/adapters/authAdapter'
import { registerUnauthorizedHandler } from '../services/api/apiClient'
import { getRememberedDemoEmail } from '../services/authService'
import type {
  AuthUser,
  LoginCredentials,
  RegistrationDraft,
} from '../types/auth'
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

  const logout = useCallback(() => {
    authAdapter.logout()
    setUser(null)
  }, [])

  useEffect(() => {
    registerUnauthorizedHandler(logout)
    return () => registerUnauthorizedHandler(null)
  }, [logout])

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

  const register = useCallback(async (draft: RegistrationDraft) => {
    setIsLoading(true)
    try {
      const createdUser = await authAdapter.register(draft)
      setUser(createdUser)
      return createdUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      rememberedDemoEmail,
      login,
      loginAsDemoRole,
      register,
      logout,
    }),
    [
      user,
      isLoading,
      rememberedDemoEmail,
      login,
      loginAsDemoRole,
      register,
      logout,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

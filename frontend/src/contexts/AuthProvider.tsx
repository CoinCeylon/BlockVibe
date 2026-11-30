import { useCallback, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  clearDemoSession,
  getRememberedDemoEmail,
  getStoredDemoSession,
  registerDemoAccount,
  signInAsDemoRole,
  signInWithDemoCredentials,
} from '../services/authService'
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
  const [user, setUser] = useState<AuthUser | null>(() => getStoredDemoSession())
  const [rememberedDemoEmail, setRememberedDemoEmail] = useState<string>(() =>
    getRememberedDemoEmail(),
  )
  const [isLoading, setIsLoading] = useState(false)

  const login = useCallback(async (credentials: LoginCredentials) => {
    setIsLoading(true)
    try {
      const authenticatedUser = await signInWithDemoCredentials(credentials)
      setUser(authenticatedUser)
      setRememberedDemoEmail(
        credentials.rememberDemoEmail ? credentials.email.trim() : '',
      )
      return authenticatedUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const loginAsDemoRole = useCallback(async (role: UserRole) => {
    setIsLoading(true)
    try {
      const authenticatedUser = await signInAsDemoRole(role)
      setUser(authenticatedUser)
      return authenticatedUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const register = useCallback(async (draft: RegistrationDraft) => {
    setIsLoading(true)
    try {
      const createdUser = await registerDemoAccount(draft)
      setUser(createdUser)
      return createdUser
    } finally {
      setIsLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    clearDemoSession()
    setUser(null)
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

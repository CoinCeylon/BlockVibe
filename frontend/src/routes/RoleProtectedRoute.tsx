import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { ROLE_HOME_ROUTES, ROUTES } from '../constants/routes'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/common'

export interface RoleProtectedRouteProps {
  allowedRoles: UserRole[]
  children: ReactNode
}

/**
 * UI-level role route guard redirecting mismatched demo roles to their workspace.
 * Does not replace backend authorization checks.
 */
export function RoleProtectedRoute({
  allowedRoles,
  children,
}: RoleProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, onboardingRequired } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <Spinner size="lg" label="Checking role access" />
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location.pathname }} replace />
  }

  if (onboardingRequired) {
    return <Navigate to={ROUTES.ONBOARDING} replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role]} replace />
  }

  return <>{children}</>
}

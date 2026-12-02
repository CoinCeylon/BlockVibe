import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Spinner } from '../components/ui'
import { ROUTES } from '../constants/routes'
import { useAuth } from '../hooks/useAuth'

export interface ProtectedRouteProps {
  children: ReactNode
  allowOnboardingPending?: boolean
}

/**
 * UI-level route guard enforcing authenticated sessions and onboarding gate.
 * Server-side authorization is enforced by backend APIs.
 */
export function ProtectedRoute({
  children,
  allowOnboardingPending = false,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, onboardingRequired, user } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <Spinner size="lg" label="Checking session" />
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location.pathname }} replace />
  }

  if (!allowOnboardingPending && onboardingRequired) {
    return <Navigate to={ROUTES.ONBOARDING} replace />
  }

  return <>{children}</>
}

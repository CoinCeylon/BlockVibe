import { Navigate } from 'react-router-dom'
import { AuthLayout, LoginForm } from '../../components/auth'
import { ROLE_HOME_ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'

export function LoginPage() {
  const { user, isAuthenticated } = useAuth()

  if (isAuthenticated && user) {
    return <Navigate to={ROLE_HOME_ROUTES[user.role]} replace />
  }

  return (
    <AuthLayout maxWidthClass="max-w-md">
      <LoginForm />
    </AuthLayout>
  )
}

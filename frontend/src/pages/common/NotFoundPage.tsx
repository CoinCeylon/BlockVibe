import { ArrowLeft, Compass, Home } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PublicLayout } from '../../components/layout/PublicLayout'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'

export function NotFoundPage() {
  const { user, isAuthenticated } = useAuth()
  const workspaceHref =
    isAuthenticated && user ? ROLE_HOME_ROUTES[user.role] : ROUTES.LOGIN

  return (
    <PublicLayout>
      <section className="flex min-h-[65vh] items-center justify-center bg-[#F8FAFC] px-4 py-16">
        <Card
          padding="lg"
          className="w-full max-w-lg border-[#E2E8F0] bg-white text-center"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F172A]/5 text-[#0F172A]">
            <Compass className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-4 text-xs font-semibold tracking-wider text-[#059669] uppercase">
            Error 404
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#0F172A]">
            Page Not Found
          </h1>
          <p className="mt-2 text-sm text-[#64748B]">
            The requested FairTender route does not exist or may have moved to
            an updated workspace module.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link to={ROUTES.HOME}>
              <Button
                variant="outline"
                size="md"
                leftIcon={<Home className="h-4 w-4" aria-hidden="true" />}
              >
                Landing Page
              </Button>
            </Link>
            <Link to={workspaceHref}>
              <Button
                variant="primary"
                size="md"
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                {isAuthenticated ? 'Go to My Workspace' : 'Sign In'}
              </Button>
            </Link>
          </div>
        </Card>
      </section>
    </PublicLayout>
  )
}

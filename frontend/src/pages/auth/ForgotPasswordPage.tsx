import { CheckCircle2, KeyRound, Mail } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AuthLayout } from '../../components/auth'
import { Logo } from '../../components/common'
import { Badge, Button, Card, Input } from '../../components/ui'
import { ROUTES } from '../../constants/routes'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { isValidEmail } from '../../utils/validators'

export function ForgotPasswordPage() {
  const { isIntegrationMode } = useIntegrationMode()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | undefined>()
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!email.trim()) {
      setError('Enter your organization email address.')
      return
    }
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.')
      return
    }
    setError(undefined)
    setSubmitted(true)
  }

  return (
    <AuthLayout maxWidthClass="max-w-md">
      <Card variant="elevated" padding="lg">
        <div className="mb-6">
          <div className="mb-4 hidden lg:block">
            <Logo theme="light" size="md" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Reset password
            </h1>
            <Badge variant={isIntegrationMode ? 'blue' : 'amber'} size="sm" dot>
              {isIntegrationMode ? 'Integration Mode' : 'Demo Mode'}
            </Badge>
          </div>
          <p className="mt-1.5 text-sm text-[#64748B]">
            {isIntegrationMode
              ? 'Password recovery requires the confirmed FastAPI authentication endpoint in backend/.'
              : 'Password recovery emails are simulated in this frontend prototype.'}
          </p>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#059669]">
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />
                <span>Simulated Reset Request Recorded</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed">
                In a production deployment, reset instructions would be sent to{' '}
                <span className="font-semibold break-all">{email.trim()}</span>.
                For now, use the demo login presets on the Sign In screen.
              </p>
            </div>

            <Link to={ROUTES.LOGIN} className="block">
              <Button variant="primary" fullWidth>
                Return to Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            autoComplete="off"
            className="space-y-4"
          >
            <Input
              label="Work Email"
              name="fairtender-recovery-email"
              type="email"
              autoComplete="off"
              placeholder="name@organization.org"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError(undefined)
              }}
              error={error}
              leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
              required
              disabled={isIntegrationMode}
            />

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={isIntegrationMode}
              leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
            >
              {isIntegrationMode
                ? 'Backend Recovery Endpoint Not Configured'
                : 'Simulate Reset Request'}
            </Button>

            <p className="text-center text-sm text-[#64748B]">
              Remembered your credentials?{' '}
              <Link
                to={ROUTES.LOGIN}
                className="font-semibold text-[#059669] hover:underline"
              >
                Back to Sign In
              </Link>
            </p>
          </form>
        )}
      </Card>
    </AuthLayout>
  )
}

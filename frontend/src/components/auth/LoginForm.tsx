import { AlertCircle, Eye, EyeOff, Lock, Mail, Sparkles } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { DEMO_ACCOUNT_PASSWORD, DEMO_ACCOUNT_PRESETS } from '../../data/mockUsers'
import { useAuth } from '../../hooks/useAuth'
import type { FieldErrors } from '../../types/auth'
import type { UserRole } from '../../types/common'
import { validateLoginForm } from '../../utils/validators'
import type { LoginField } from '../../utils/validators'
import { Logo } from '../common'
import { Badge, Button, Card, Input } from '../ui'

export function LoginForm() {
  const navigate = useNavigate()
  const { login, loginAsDemoRole, isLoading, rememberedDemoEmail } = useAuth()

  const [email, setEmail] = useState(rememberedDemoEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberDemoEmail, setRememberDemoEmail] = useState(
    Boolean(rememberedDemoEmail),
  )
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<LoginField>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [activeDemoEmail, setActiveDemoEmail] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const errors = validateLoginForm({
      email,
      password,
      rememberDemoEmail,
    })
    setFieldErrors(errors)

    if (Object.keys(errors).length > 0) {
      return
    }

    try {
      const authenticatedUser = await login({
        email,
        password,
        rememberDemoEmail,
      })
      navigate(ROLE_HOME_ROUTES[authenticatedUser.role], { replace: true })
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Unable to sign in. Please check your credentials.',
      )
    }
  }

  const handleDemoLogin = async (role: UserRole, demoEmail: string) => {
    setFormError(null)
    setFieldErrors({})
    setActiveDemoEmail(demoEmail)
    try {
      const demoUser = await loginAsDemoRole(role, demoEmail)
      navigate(ROLE_HOME_ROUTES[demoUser.role], { replace: true })
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Unable to sign in with the selected demo account.',
      )
    } finally {
      setActiveDemoEmail(null)
    }
  }

  return (
    <Card variant="elevated" padding="lg">
      <div className="mb-6">
        <div className="mb-4 hidden lg:block">
          <Logo theme="light" size="md" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Welcome back
          </h1>
          <Badge variant="amber" size="sm" dot>
            Demo Auth
          </Badge>
        </div>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Sign in to access your FairTender procurement workspace.
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        autoComplete="off"
        className="space-y-4"
      >
        <Input
          label="Work Email"
          name="fairtender-work-email"
          type="email"
          autoComplete="off"
          placeholder="name@organization.org"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }))
            }
          }}
          error={fieldErrors.email}
          leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          required
        />

        <Input
          label="Password"
          name="fairtender-password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }))
            }
          }}
          error={fieldErrors.password}
          leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="cursor-pointer rounded p-0.5 text-[#64748B] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#64748B]">
            <input
              type="checkbox"
              checked={rememberDemoEmail}
              onChange={(e) => setRememberDemoEmail(e.target.checked)}
              className="h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
            />
            <span>Remember demo email preference</span>
          </label>

          <Link
            to={ROUTES.FORGOT_PASSWORD}
            className="text-xs font-semibold text-[#2563EB] hover:underline"
          >
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          isLoading={isLoading && activeDemoEmail === null}
        >
          Sign In
        </Button>
      </form>

      {/* Clearly labelled Demo Login section */}
      <div className="mt-6 border-t border-[#E2E8F0] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <Sparkles className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            Quick Demo Login (Frontend Simulation)
          </span>
          <span className="font-mono text-[11px] text-[#64748B]">
            Pass: {DEMO_ACCOUNT_PASSWORD}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {DEMO_ACCOUNT_PRESETS.map((preset) => (
            <button
              key={preset.email}
              type="button"
              disabled={isLoading}
              onClick={() => handleDemoLogin(preset.role, preset.email)}
              className="flex w-full min-w-0 cursor-pointer flex-col items-start overflow-hidden rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-left transition-colors hover:border-[#10B981] hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="text-xs font-semibold text-[#0F172A]">
                {isLoading && activeDemoEmail === preset.email
                  ? 'Signing in...'
                  : preset.title}
              </span>
              <span className="mt-0.5 w-full truncate text-[11px] font-medium text-[#475569]">
                {preset.organizationName}
              </span>
              <span
                title={preset.email}
                className="mt-1 w-full break-all font-mono text-[11px] leading-snug text-[#64748B]"
              >
                {preset.email}
              </span>
            </button>
          ))}
        </div>
      </div>

      <p className="mt-6 text-center text-sm text-[#64748B]">
        New to FairTender?{' '}
        <Link
          to={ROUTES.REGISTER}
          className="font-semibold text-[#059669] hover:underline"
        >
          Create Account
        </Link>
      </p>
    </Card>
  )
}

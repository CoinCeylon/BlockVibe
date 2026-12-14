import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import type { FieldErrors } from '../../types/auth'
import { extractAuthErrorMessage } from '../../utils/authErrors'
import {
  validateIntegrationRegistration,
  type IntegrationRegistrationField,
} from '../../utils/validators'
import { Logo } from '../common'
import { Badge, Button, Card, Input } from '../ui'

export function BackendRegisterForm() {
  const { register, isLoading } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<
    FieldErrors<IntegrationRegistrationField>
  >({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [confirmationMessage, setConfirmationMessage] = useState<string | null>(
    null,
  )

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isLoading) return

    setSubmitError(null)

    const errors = validateIntegrationRegistration({
      email,
      password,
      confirmPassword,
      acceptedTerms,
      acceptedPrivacy,
    })
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    try {
      const result = await register({
        role: '',
        fullName: '',
        email,
        phone: '',
        password,
        confirmPassword,
        organizationName: '',
        organizationType: '',
        registrationNumber: '',
        country: '',
        organizationAddress: '',
        acceptedTerms,
        acceptedPrivacy,
      })
      setConfirmationMessage(result.message)
    } catch (error) {
      setSubmitError(
        extractAuthErrorMessage(
          error,
          'Unable to submit registration request.',
        ),
      )
    }
  }

  return (
    <Card variant="elevated" padding="lg">
      <div className="mb-5">
        <div className="mb-4 hidden lg:block">
          <Logo theme="light" size="md" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Create your account
          </h1>
          <Badge variant="blue" size="sm" dot>
            Backend Registration
          </Badge>
        </div>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Register with your email and a password (12+ characters). Buyer or
          Supplier organization setup runs after email confirmation and sign-in.
        </p>
      </div>

      {confirmationMessage ? (
        <div className="space-y-4 py-1">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-[#059669]">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              <span>Registration Request Accepted (202)</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#0F172A]">
              {confirmationMessage}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Email Confirmation Required</p>
            <p className="mt-1">
              You are not signed in automatically. Confirm your email address
              before signing in—once verified, FairTender will guide you through
              Buyer or Supplier organization onboarding. Note: public
              registration email delivery has not yet completed end-to-end
              verification in the backend environment.
            </p>
          </div>

          <Link to={ROUTES.LOGIN} className="block">
            <Button variant="primary" size="lg" fullWidth>
              Go to Sign In
            </Button>
          </Link>
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          autoComplete="off"
          className="space-y-4"
        >
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{submitError}</span>
            </div>
          )}

          <Input
            label="Work Email"
            name="fairtender-register-email"
            type="email"
            autoComplete="off"
            placeholder="name@organization.org"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              setFieldErrors((prev) => ({ ...prev, email: undefined }))
            }}
            error={fieldErrors.email}
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
            required
          />

          <Input
            label="Password"
            name="fairtender-register-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Minimum 12 characters"
            helperText="Backend registration requires at least 12 characters."
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setFieldErrors((prev) => ({ ...prev, password: undefined }))
            }}
            error={fieldErrors.password}
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            rightIcon={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="cursor-pointer rounded p-0.5 text-[#64748B] hover:text-[#0F172A]"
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

          <Input
            label="Confirm Password"
            name="fairtender-register-confirm-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value)
              setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }))
            }}
            error={fieldErrors.confirmPassword}
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
            required
          />

          <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs">
            <label className="flex cursor-pointer items-start gap-2 text-[#0F172A]">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => {
                  setAcceptedTerms(e.target.checked)
                  setFieldErrors((prev) => ({
                    ...prev,
                    acceptedTerms: undefined,
                  }))
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
              />
              <span>
                I acknowledge that Buyer or Supplier organization details are
                configured after sign-in and Auditors are administrator-provisioned.
              </span>
            </label>
            {fieldErrors.acceptedTerms && (
              <p className="text-xs font-medium text-red-600">
                {fieldErrors.acceptedTerms}
              </p>
            )}

            <label className="flex cursor-pointer items-start gap-2 text-[#0F172A]">
              <input
                type="checkbox"
                checked={acceptedPrivacy}
                onChange={(e) => {
                  setAcceptedPrivacy(e.target.checked)
                  setFieldErrors((prev) => ({
                    ...prev,
                    acceptedPrivacy: undefined,
                  }))
                }}
                className="mt-0.5 h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
              />
              <span>
                I understand email confirmation is required before access is
                granted.
              </span>
            </label>
            {fieldErrors.acceptedPrivacy && (
              <p className="text-xs font-medium text-red-600">
                {fieldErrors.acceptedPrivacy}
              </p>
            )}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isLoading}
          >
            Create Account
          </Button>

          <p className="pt-1 text-center text-sm text-[#64748B]">
            Already have an account?{' '}
            <Link
              to={ROUTES.LOGIN}
              className="font-semibold text-[#059669] hover:underline"
            >
              Sign In
            </Link>
          </p>
        </form>
      )}
    </Card>
  )
}

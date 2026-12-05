import {
  AlertCircle,
  Building2,
  CheckCircle2,
  LogOut,
  Phone,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { isAppApiError } from '../../services/api/apiErrors'
import type { FieldErrors } from '../../types/auth'
import type { OnboardingOrganizationType } from '../../types/authApi'
import { extractAuthErrorMessage } from '../../utils/authErrors'
import { mapOnboardingRequest } from '../../utils/authMappers'
import { cn } from '../../utils/cn'
import { Logo } from '../common'
import { Badge, Button, Card, Input } from '../ui'

type OnboardingField =
  | 'fullName'
  | 'organizationName'
  | 'organizationType'

export function OnboardingForm() {
  const navigate = useNavigate()
  const { user, completeOnboarding, refreshCurrentUser, logout, isLoading } =
    useAuth()

  const [organizationType, setOrganizationType] =
    useState<OnboardingOrganizationType>('buyer')
  const [fullName, setFullName] = useState(
    user?.fullName && user.fullName !== user.email.split('@')[0]
      ? user.fullName
      : '',
  )
  const [organizationName, setOrganizationName] = useState('')
  const [phone, setPhone] = useState(user?.phone ?? '')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<OnboardingField>>(
    {},
  )
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [conflictDetected, setConflictDetected] = useState(false)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isLoading) return

    setSubmitError(null)
    setConflictDetected(false)

    const errors: FieldErrors<OnboardingField> = {}
    if (!fullName.trim()) {
      errors.fullName = 'Full name is required.'
    }
    if (!organizationName.trim()) {
      errors.organizationName = 'Organization name is required.'
    }
    if (organizationType !== 'buyer' && organizationType !== 'supplier') {
      errors.organizationType = 'Select Buyer or Supplier organization.'
    }

    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return

    try {
      const payload = mapOnboardingRequest({
        fullName,
        organizationName,
        organizationType,
        phone,
        registrationNumber,
      })
      const updatedUser = await completeOnboarding(payload)
      navigate(ROLE_HOME_ROUTES[updatedUser.role], { replace: true })
    } catch (error) {
      if (isAppApiError(error) && error.details.statusCode === 409) {
        setConflictDetected(true)
      }
      setSubmitError(
        extractAuthErrorMessage(
          error,
          'Unable to complete organization onboarding.',
        ),
      )
    }
  }

  const handleRefreshStatus = async () => {
    setSubmitError(null)
    try {
      const updated = await refreshCurrentUser()
      if (!updated.onboardingRequired) {
        navigate(ROLE_HOME_ROUTES[updated.role], { replace: true })
      }
    } catch (error) {
      setSubmitError(
        extractAuthErrorMessage(error, 'Unable to refresh account state.'),
      )
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate(ROUTES.LOGIN, { replace: true })
  }

  return (
    <Card variant="elevated" padding="lg">
      <div className="mb-6">
        <div className="mb-4 hidden lg:block">
          <Logo theme="light" size="md" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Complete Organization Onboarding
          </h1>
          <Badge variant="blue" size="sm" dot>
            Verified Account Setup
          </Badge>
        </div>
        <p className="mt-1.5 text-sm text-[#64748B]">
          Register your primary Buyer or Supplier organization for{' '}
          <span className="font-semibold text-[#0F172A]">
            {user?.email ?? 'your account'}
          </span>
          . Auditor access is administrator-provisioned only.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-5 space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{submitError}</span>
          </div>
          {conflictDetected && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRefreshStatus()}
            >
              Refresh Verified Account Status
            </Button>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-4"
      >
        <div>
          <label className="mb-2 block text-sm font-medium text-[#0F172A]">
            Organization Type <span className="text-red-500">*</span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                {
                  value: 'buyer' as const,
                  title: 'Buyer Organization',
                  description: 'Publish tenders, evaluate bids & manage escrow',
                  icon: Building2,
                },
                {
                  value: 'supplier' as const,
                  title: 'Supplier Organization',
                  description: 'Submit sealed quotations & deliver contracts',
                  icon: Store,
                },
              ] as const
            ).map((option) => {
              const Icon = option.icon
              const selected = organizationType === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setOrganizationType(option.value)}
                  aria-pressed={selected}
                  className={cn(
                    'flex cursor-pointer flex-col items-start rounded-xl border p-3.5 text-left transition-all',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                    selected
                      ? 'border-[#10B981] bg-emerald-50/50 shadow-xs ring-1 ring-[#10B981]'
                      : 'border-[#E2E8F0] bg-white hover:border-slate-300',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={cn(
                        'flex h-8 w-8 items-center justify-center rounded-lg',
                        selected
                          ? 'bg-[#10B981] text-white'
                          : 'bg-slate-100 text-[#0F172A]',
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {selected && (
                      <CheckCircle2
                        className="h-4 w-4 text-[#10B981]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <p className="mt-2.5 text-sm font-semibold text-[#0F172A]">
                    {option.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {option.description}
                  </p>
                </button>
              )
            })}
          </div>
          {fieldErrors.organizationType && (
            <p className="mt-1 text-xs font-medium text-red-600">
              {fieldErrors.organizationType}
            </p>
          )}
        </div>

        <Input
          label="Full Name"
          placeholder="e.g. Nadia Perera"
          value={fullName}
          onChange={(e) => {
            setFullName(e.target.value)
            setFieldErrors((prev) => ({ ...prev, fullName: undefined }))
          }}
          error={fieldErrors.fullName}
          leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
          required
        />

        <Input
          label="Organization Name"
          placeholder="e.g. Colombo Institute of Technology"
          value={organizationName}
          onChange={(e) => {
            setOrganizationName(e.target.value)
            setFieldErrors((prev) => ({ ...prev, organizationName: undefined }))
          }}
          error={fieldErrors.organizationName}
          leftIcon={<Building2 className="h-4 w-4" aria-hidden="true" />}
          required
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Phone Number (Optional)"
            type="tel"
            placeholder="+94 11 245 8810"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />}
          />
          <Input
            label="Registration Number (Optional)"
            placeholder="e.g. PV-00291844"
            value={registrationNumber}
            onChange={(e) => setRegistrationNumber(e.target.value)}
            leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            size="md"
            leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
            onClick={() => void handleLogout()}
          >
            Sign Out
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isLoading}
          >
            Complete Setup
          </Button>
        </div>
      </form>
    </Card>
  )
}

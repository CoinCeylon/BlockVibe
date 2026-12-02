import { AlertCircle, ArrowLeft, ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AuthLayout,
  BackendRegisterForm,
  OrganizationInfoForm,
  PersonalInfoForm,
  RegistrationReview,
  RegistrationStepper,
  RoleSelection,
} from '../../components/auth'
import type { RegistrationStepItem } from '../../components/auth'
import { Logo } from '../../components/common'
import { Badge, Button, Card } from '../../components/ui'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import type { AuthUser, FieldErrors, RegistrationDraft } from '../../types/auth'
import type { UserRole } from '../../types/common'
import {
  validateOrganizationInfo,
  validatePersonalInfo,
  validateRegistrationReview,
} from '../../utils/validators'
import type {
  OrganizationInfoField,
  PersonalInfoField,
  ReviewField,
} from '../../utils/validators'

const STEPS: RegistrationStepItem[] = [
  { number: 1, label: 'Account' },
  { number: 2, label: 'Personal' },
  { number: 3, label: 'Organization' },
  { number: 4, label: 'Review' },
]

const INITIAL_DRAFT: RegistrationDraft = {
  role: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
  organizationName: '',
  organizationType: '',
  registrationNumber: '',
  country: 'Sri Lanka',
  organizationAddress: '',
  acceptedTerms: false,
  acceptedPrivacy: false,
}

export function RegisterPage() {
  const navigate = useNavigate()
  const { isIntegrationMode } = useIntegrationMode()
  const { register, isLoading } = useAuth()

  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState<RegistrationDraft>(INITIAL_DRAFT)
  const [roleError, setRoleError] = useState<string | undefined>()
  const [personalErrors, setPersonalErrors] = useState<
    FieldErrors<PersonalInfoField>
  >({})
  const [orgErrors, setOrgErrors] = useState<
    FieldErrors<OrganizationInfoField>
  >({})
  const [reviewErrors, setReviewErrors] = useState<FieldErrors<ReviewField>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [createdUser, setCreatedUser] = useState<AuthUser | null>(null)

  if (isIntegrationMode) {
    return (
      <AuthLayout maxWidthClass="max-w-lg">
        <BackendRegisterForm />
      </AuthLayout>
    )
  }

  const handleRoleSelect = (role: UserRole) => {
    setRoleError(undefined)
    setDraft((prev) => ({
      ...prev,
      role,
      organizationType: prev.role === role ? prev.organizationType : '',
    }))
  }

  const handleFieldChange = (
    field: keyof RegistrationDraft,
    value: string,
  ) => {
    setDraft((prev) => ({ ...prev, [field]: value }))
    setPersonalErrors((prev) => ({ ...prev, [field]: undefined }))
    setOrgErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  const handleAgreementToggle = (
    field: 'acceptedTerms' | 'acceptedPrivacy',
    checked: boolean,
  ) => {
    setDraft((prev) => ({ ...prev, [field]: checked }))
    setReviewErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  const handleContinue = () => {
    setSubmitError(null)

    if (step === 1) {
      if (!draft.role) {
        setRoleError('Please choose an account type to continue.')
        return
      }
      setStep(2)
      return
    }

    if (step === 2) {
      const errors = validatePersonalInfo(draft)
      setPersonalErrors(errors)
      if (Object.keys(errors).length === 0) {
        setStep(3)
      }
      return
    }

    if (step === 3) {
      const errors = validateOrganizationInfo(draft)
      setOrgErrors(errors)
      if (Object.keys(errors).length === 0) {
        setStep(4)
      }
    }
  }

  const handleCreateAccount = async () => {
    setSubmitError(null)
    const errors = validateRegistrationReview(draft)
    setReviewErrors(errors)

    if (Object.keys(errors).length > 0) {
      return
    }

    try {
      const result = await register(draft)
      if (result.user) {
        setCreatedUser(result.user)
      }
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'Unable to complete demo registration.',
      )
    }
  }

  const handleGoToDashboard = () => {
    if (!createdUser) {
      return
    }
    navigate(ROLE_HOME_ROUTES[createdUser.role], { replace: true })
  }

  return (
    <AuthLayout maxWidthClass="max-w-xl">
      <Card variant="elevated" padding="lg">
        <div className="mb-5">
          <div className="mb-4 hidden lg:block">
            <Logo theme="light" size="md" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
              Create your account
            </h1>
            <Badge variant="amber" size="sm" dot>
              Demo Onboarding
            </Badge>
          </div>
        </div>

        <RegistrationStepper steps={STEPS} currentStep={step} />

        {submitError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{submitError}</span>
          </div>
        )}

        {step === 1 && (
          <RoleSelection
            selectedRole={draft.role}
            error={roleError}
            onSelectRole={handleRoleSelect}
          />
        )}

        {step === 2 && (
          <PersonalInfoForm
            draft={draft}
            errors={personalErrors}
            onChange={handleFieldChange}
          />
        )}

        {step === 3 && (
          <OrganizationInfoForm
            draft={draft}
            errors={orgErrors}
            onChange={handleFieldChange}
          />
        )}

        {step === 4 && (
          <RegistrationReview
            draft={draft}
            errors={reviewErrors}
            createdUser={createdUser}
            onToggleAgreement={handleAgreementToggle}
            onGoToDashboard={handleGoToDashboard}
          />
        )}

        {!createdUser && (
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((prev) => prev - 1)}
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Back
              </Button>
            ) : (
              <span />
            )}

            {step < 4 ? (
              <Button
                type="button"
                variant="primary"
                onClick={handleContinue}
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Continue
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                isLoading={isLoading}
                onClick={handleCreateAccount}
              >
                Create Account
              </Button>
            )}
          </div>
        )}

        {!createdUser && (
          <p className="mt-5 text-center text-sm text-[#64748B]">
            Already have an account?{' '}
            <Link
              to={ROUTES.LOGIN}
              className="font-semibold text-[#059669] hover:underline"
            >
              Sign In
            </Link>
          </p>
        )}
      </Card>
    </AuthLayout>
  )
}

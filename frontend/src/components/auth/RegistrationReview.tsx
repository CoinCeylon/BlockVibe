import { CheckCircle2, ShieldCheck } from 'lucide-react'
import type { AuthUser, FieldErrors, RegistrationDraft } from '../../types/auth'
import type { ReviewField } from '../../utils/validators'
import { Badge, Button } from '../ui'

export interface RegistrationReviewProps {
  draft: RegistrationDraft
  errors: FieldErrors<ReviewField>
  createdUser: AuthUser | null
  onToggleAgreement: (
    field: 'acceptedTerms' | 'acceptedPrivacy',
    checked: boolean,
  ) => void
  onGoToDashboard: () => void
}

export function RegistrationReview({
  draft,
  errors,
  createdUser,
  onToggleAgreement,
  onGoToDashboard,
}: RegistrationReviewProps) {
  if (createdUser) {
    return (
      <div className="space-y-5 py-2 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#10B981]">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>

        <div>
          <Badge variant="emerald" size="md" dot>
            Demo Registration Complete
          </Badge>
          <h2 className="mt-3 text-xl font-bold text-[#0F172A]">
            Welcome to FairTender, {createdUser.fullName}
          </h2>
          <p className="mt-1.5 text-sm text-[#64748B]">
            Your simulated <span className="font-semibold capitalize">{createdUser.role}</span>{' '}
            demo account for <span className="font-semibold">{createdUser.organizationName}</span>{' '}
            is active for this browser session.
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-left text-xs text-[#64748B]">
          <p className="font-semibold text-[#0F172A]">
            Important Prototype Notice
          </p>
          <p className="mt-1 leading-relaxed">
            This registration runs in frontend demo mode only. No data was sent
            to a backend server, and no password was saved in browser storage.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          fullWidth
          onClick={onGoToDashboard}
        >
          Open {createdUser.role.charAt(0).toUpperCase() + createdUser.role.slice(1)} Dashboard
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Review and Complete
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Confirm your account summary before creating your demo workspace.
        </p>
      </div>

      {/* Summary card — password is intentionally never displayed */}
      <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]">
        <div className="flex items-center justify-between px-4 py-3 text-sm">
          <span className="text-[#64748B]">Account Type</span>
          <Badge variant="emerald" size="sm" className="capitalize">
            {draft.role || 'Not selected'}
            {draft.role === 'auditor' ? ' (Demo-Only)' : ''}
          </Badge>
        </div>

        <div className="grid gap-2 px-4 py-3 text-xs sm:grid-cols-2">
          <div>
            <p className="text-[#64748B]">Representative</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {draft.fullName}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Email</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">{draft.email}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Phone</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">{draft.phone}</p>
          </div>
          <div>
            <p className="text-[#64748B]">Organization</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {draft.organizationName}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Organization Type</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {draft.organizationType}
            </p>
          </div>
          <div>
            <p className="text-[#64748B]">Country</p>
            <p className="mt-0.5 font-semibold text-[#0F172A]">
              {draft.country}
            </p>
          </div>
          {draft.registrationNumber && (
            <div className="sm:col-span-2">
              <p className="text-[#64748B]">Registration / License ID</p>
              <p className="mt-0.5 font-mono font-semibold text-[#0F172A]">
                {draft.registrationNumber}
              </p>
            </div>
          )}
          <div className="sm:col-span-2">
            <p className="text-[#64748B]">Address</p>
            <p className="mt-0.5 font-medium text-[#0F172A]">
              {draft.organizationAddress}
            </p>
          </div>
        </div>
      </div>

      {/* Acknowledgements */}
      <div className="space-y-3">
        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#0F172A]">
            <input
              type="checkbox"
              checked={draft.acceptedTerms}
              onChange={(e) =>
                onToggleAgreement('acceptedTerms', e.target.checked)
              }
              className="mt-0.5 h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
            />
            <span>
              I acknowledge the FairTender demo terms and understand this is a
              frontend prototype environment for UniHack 2026.
            </span>
          </label>
          {errors.acceptedTerms && (
            <p className="mt-1 pl-6 text-xs font-medium text-red-600">
              {errors.acceptedTerms}
            </p>
          )}
        </div>

        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[#0F172A]">
            <input
              type="checkbox"
              checked={draft.acceptedPrivacy}
              onChange={(e) =>
                onToggleAgreement('acceptedPrivacy', e.target.checked)
              }
              className="mt-0.5 h-4 w-4 rounded border-[#E2E8F0] accent-[#10B981]"
            />
            <span>
              I acknowledge the privacy notice: passwords are never displayed
              or stored in browser storage.
            </span>
          </label>
          {errors.acceptedPrivacy && (
            <p className="mt-1 pl-6 text-xs font-medium text-red-600">
              {errors.acceptedPrivacy}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-[#059669]">
        <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Simulated registration creates an in-session demo account with no
          live backend persistence.
        </span>
      </div>
    </div>
  )
}

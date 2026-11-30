import { Eye, EyeOff, Lock, Mail, Phone, User } from 'lucide-react'
import { useState } from 'react'
import type { FieldErrors, RegistrationDraft } from '../../types/auth'
import type { PersonalInfoField } from '../../utils/validators'
import { Input } from '../ui'

export interface PersonalInfoFormProps {
  draft: RegistrationDraft
  errors: FieldErrors<PersonalInfoField>
  onChange: (field: keyof RegistrationDraft, value: string) => void
}

export function PersonalInfoForm({
  draft,
  errors,
  onChange,
}: PersonalInfoFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Personal Information
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Enter contact and demo credential details for the primary account
          representative.
        </p>
      </div>

      <Input
        label="Full Name"
        placeholder="e.g. Nadia Perera"
        value={draft.fullName}
        onChange={(e) => onChange('fullName', e.target.value)}
        error={errors.fullName}
        leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
        required
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Email Address"
          type="email"
          autoComplete="email"
          placeholder="name@organization.org"
          value={draft.email}
          onChange={(e) => onChange('email', e.target.value)}
          error={errors.email}
          leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          required
        />

        <Input
          label="Phone Number"
          type="tel"
          autoComplete="tel"
          placeholder="+94 11 245 8810"
          value={draft.phone}
          onChange={(e) => onChange('phone', e.target.value)}
          error={errors.phone}
          leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />}
          required
        />
      </div>

      <Input
        label="Password"
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder="At least 8 characters"
        helperText="Used for current demo session only; never persisted to browser storage."
        value={draft.password}
        onChange={(e) => onChange('password', e.target.value)}
        error={errors.password}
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
        type={showConfirmPassword ? 'text' : 'password'}
        autoComplete="new-password"
        placeholder="Re-enter password"
        value={draft.confirmPassword}
        onChange={(e) => onChange('confirmPassword', e.target.value)}
        error={errors.confirmPassword}
        leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
        rightIcon={
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            aria-label={
              showConfirmPassword
                ? 'Hide confirm password'
                : 'Show confirm password'
            }
            className="cursor-pointer rounded p-0.5 text-[#64748B] hover:text-[#0F172A]"
          >
            {showConfirmPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        }
        required
      />
    </div>
  )
}

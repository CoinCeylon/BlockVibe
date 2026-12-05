import { Building2, CheckCircle2, ClipboardCheck, PackageCheck, ShieldAlert } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { UserRole } from '../../types/common'
import { cn } from '../../utils/cn'
import { Badge } from '../ui'

interface RoleCardOption {
  role: UserRole
  title: string
  description: string
  icon: LucideIcon
  note?: string
}

const ROLE_OPTIONS: RoleCardOption[] = [
  {
    role: 'buyer',
    title: 'Buyer',
    description: 'Create tenders, evaluate quotations and manage payments.',
    icon: Building2,
  },
  {
    role: 'supplier',
    title: 'Supplier',
    description: 'Discover tenders, submit quotations and receive payments.',
    icon: PackageCheck,
  },
  {
    role: 'auditor',
    title: 'Auditor',
    description: 'Review procurement and transaction records.',
    icon: ClipboardCheck,
    note: 'Demo-only in prototype. Production auditor access requires institutional authorization.',
  },
]

export interface RoleSelectionProps {
  selectedRole: UserRole | ''
  error?: string
  onSelectRole: (role: UserRole) => void
}

export function RoleSelection({
  selectedRole,
  error,
  onSelectRole,
}: RoleSelectionProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0F172A]">
          Select your account type
        </h2>
        <p className="mt-1 text-sm text-[#64748B]">
          Choose how your organization will participate on FairTender.
        </p>
      </div>

      <div role="radiogroup" aria-label="Account type" className="space-y-3">
        {ROLE_OPTIONS.map((option) => {
          const Icon = option.icon
          const isSelected = selectedRole === option.role

          return (
            <button
              key={option.role}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onSelectRole(option.role)}
              className={cn(
                'flex w-full cursor-pointer items-start gap-3.5 rounded-xl border p-4 text-left transition-all',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                isSelected
                  ? 'border-[#10B981] bg-emerald-50/40 ring-1 ring-[#10B981]'
                  : 'border-[#E2E8F0] bg-white hover:border-slate-300 hover:bg-[#F8FAFC]',
              )}
            >
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                  isSelected
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#0F172A] text-[#10B981]',
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0F172A]">
                    {option.title}
                  </span>
                  <div className="flex items-center gap-2">
                    {option.role === 'auditor' && (
                      <Badge variant="amber" size="sm">
                        Demo-Only
                      </Badge>
                    )}
                    {isSelected && (
                      <CheckCircle2
                        className="h-4.5 w-4.5 text-[#10B981]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                  {option.description}
                </p>

                {option.note && (
                  <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-snug text-amber-800">
                    <ShieldAlert
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{option.note}</span>
                  </p>
                )}
              </div>
            </button>
          )
        })}
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

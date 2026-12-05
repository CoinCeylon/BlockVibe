import { Building2, Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ROLE_HOME_ROUTES } from '../../constants/routes'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { useOrganizationContext } from '../../hooks/useOrganizationContext'
import { cn } from '../../utils/cn'

export function OrganizationSelector() {
  const { isIntegrationMode } = useIntegrationMode()
  const {
    activeOrganization,
    memberships,
    activeOrganizationId,
    isSwitching,
    error,
    switchOrganization,
  } = useOrganizationContext()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEscapeKey(open, () => setOpen(false))

  useEffect(() => {
    if (!open) return
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  if (!isIntegrationMode || !activeOrganization || memberships.length === 0) {
    return null
  }

  const canSwitch = memberships.length > 1

  const handleSelect = async (organizationId: string) => {
    setOpen(false)
    const verified = await switchOrganization(organizationId)
    navigate(ROLE_HOME_ROUTES[verified.role], { replace: true })
  }

  return (
    <div ref={containerRef} className="relative hidden md:block">
      <button
        type="button"
        disabled={!canSwitch || isSwitching}
        onClick={() => canSwitch && setOpen((prev) => !prev)}
        aria-expanded={canSwitch ? open : undefined}
        title={error ?? activeOrganization.organizationName}
        className={cn(
          'inline-flex max-w-[220px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A]',
          canSwitch
            ? 'cursor-pointer hover:border-[#10B981] hover:bg-emerald-50/40'
            : 'cursor-default',
        )}
      >
        <Building2
          className="h-3.5 w-3.5 shrink-0 text-[#059669]"
          aria-hidden="true"
        />
        <span className="truncate">{activeOrganization.organizationName}</span>
        {canSwitch && (
          <ChevronDown
            className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
            aria-hidden="true"
          />
        )}
      </button>

      {open && canSwitch && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl"
        >
          <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
            Verified Memberships
          </p>
          {error && (
            <p className="mx-2 mb-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
              {error}
            </p>
          )}
          <div className="space-y-1">
            {memberships.map((membership) => {
              const isSelected =
                membership.organizationId === activeOrganizationId
              return (
                <button
                  key={membership.organizationId}
                  type="button"
                  role="menuitem"
                  disabled={isSwitching}
                  onClick={() => void handleSelect(membership.organizationId)}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors',
                    isSelected
                      ? 'bg-emerald-50 font-semibold text-[#059669]'
                      : 'text-[#0F172A] hover:bg-[#F8FAFC]',
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate">{membership.organizationName}</p>
                    <p className="text-[11px] capitalize text-[#64748B]">
                      Role: {membership.role}
                    </p>
                  </div>
                  {isSelected && (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

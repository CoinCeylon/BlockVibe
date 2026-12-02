import { ChevronDown, LogOut, Settings, User as UserIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ROLE_SETTINGS_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { Avatar, Badge } from '../ui'

export function ProfileDropdown() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEscapeKey(isOpen, () => setIsOpen(false))

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [isOpen])

  if (!user) {
    return null
  }

  const handleLogout = async () => {
    setIsOpen(false)
    const result = await logout()
    navigate(ROUTES.LOGIN, {
      replace: true,
      state: result.serverLogoutError
        ? { logoutWarning: result.serverLogoutError }
        : undefined,
    })
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-left transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
      >
        <Avatar name={user.fullName} size="sm" status="verified" />
        <div className="hidden text-left sm:block">
          <p className="max-w-[130px] truncate text-xs font-semibold text-[#0F172A]">
            {user.fullName}
          </p>
          <p className="text-[11px] capitalize text-[#64748B]">{user.role}</p>
        </div>
        <ChevronDown
          className="h-4 w-4 text-[#64748B]"
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-2 w-64 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-xl"
        >
          <div className="border-b border-[#E2E8F0] px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-[#0F172A]">
                {user.fullName}
              </p>
              <Badge variant="emerald" size="sm" className="capitalize">
                {user.role}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#64748B]">
              {user.organizationName}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {user.email}
            </p>
          </div>

          <div className="py-1.5">
            <Link
              role="menuitem"
              to={ROLE_SETTINGS_ROUTES[user.role]}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
            >
              <Settings className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
              <span>Workspace Settings</span>
            </Link>
            <Link
              role="menuitem"
              to={ROUTES.HOME}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
            >
              <UserIcon className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
              <span>Public Landing Page</span>
            </Link>
          </div>

          <div className="border-t border-[#E2E8F0] pt-1.5">
            <button
              role="menuitem"
              type="button"
              onClick={() => void handleLogout()}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

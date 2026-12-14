import { LogOut, X } from 'lucide-react'
import { useEffect } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ROLE_SIDEBAR_NAVIGATION } from '../../constants/navigation'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { cn } from '../../utils/cn'
import { Logo } from '../common'
import { Avatar, Badge } from '../ui'

export interface MobileNavigationProps {
  isOpen: boolean
  onClose: () => void
}

export function MobileNavigation({ isOpen, onClose }: MobileNavigationProps) {
  const { user, logout } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const navigate = useNavigate()

  useEscapeKey(isOpen, onClose)

  useEffect(() => {
    if (!isOpen) {
      return
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  if (!isOpen || !user) {
    return null
  }

  const navItems = ROLE_SIDEBAR_NAVIGATION[user.role]

  const handleLogout = async () => {
    onClose()
    const result = await logout()
    navigate(ROUTES.LOGIN, {
      replace: true,
      state: result.serverLogoutError
        ? { logoutWarning: result.serverLogoutError }
        : undefined,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile workspace navigation"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-[#020617]/65 backdrop-blur-xs"
      />

      <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0F172A] text-white shadow-2xl">
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link to={ROLE_HOME_ROUTES[user.role]} onClick={onClose}>
            <Logo theme="dark" size="sm" showSubtitle />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          <div className="mb-2 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {user.role} Portal
            </span>
            <Badge variant="darkSurface" size="sm">
              {isIntegrationMode ? 'Verified' : 'Demo'}
            </Badge>
          </div>

          {navItems.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.href}
                to={item.href}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
                  )
                }
              >
                <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="border-t border-slate-800 p-3">
          <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-[#020617]/60 p-2.5">
            <Avatar name={user.fullName} size="sm" status="verified" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {user.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {user.organizationName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-red-500/15 hover:text-red-300"
          >
            <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  )
}

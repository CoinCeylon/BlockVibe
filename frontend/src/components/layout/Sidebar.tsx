import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ROLE_SIDEBAR_NAVIGATION } from '../../constants/navigation'
import { ROLE_HOME_ROUTES, ROUTES } from '../../constants/routes'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { cn } from '../../utils/cn'
import { Logo } from '../common'
import { Avatar, Badge } from '../ui'

export interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const { user, logout } = useAuth()
  const { isIntegrationMode } = useIntegrationMode()
  const navigate = useNavigate()

  if (!user) {
    return null
  }

  const navItems = ROLE_SIDEBAR_NAVIGATION[user.role]

  const handleLogout = async () => {
    const result = await logout()
    navigate(ROUTES.LOGIN, {
      replace: true,
      state: result.serverLogoutError
        ? { logoutWarning: result.serverLogoutError }
        : undefined,
    })
  }

  return (
    <aside
      aria-label="Workspace sidebar"
      className={cn(
        'hidden shrink-0 flex-col border-r border-slate-800 bg-[#0F172A] text-white transition-all duration-200 lg:flex',
        collapsed ? 'w-20' : 'w-68',
      )}
    >
      {/* Top logo & collapse toggle */}
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        <Link
          to={ROLE_HOME_ROUTES[user.role]}
          className={cn(
            'overflow-hidden rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
            collapsed && 'mx-auto',
          )}
        >
          {collapsed ? (
            <Logo theme="dark" size="sm" className="[&>span:last-child]:hidden" />
          ) : (
            <Logo theme="dark" size="sm" showSubtitle />
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <PanelLeftClose className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="flex justify-center border-b border-slate-800 py-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <PanelLeftOpen className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {!collapsed && (
          <div className="mb-2 flex items-center justify-between px-2.5">
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {user.role} Portal
            </span>
            <Badge variant="darkSurface" size="sm">
              {isIntegrationMode ? 'Verified' : 'Demo'}
            </Badge>
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.href}
              to={item.href}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
                  collapsed && 'justify-center px-2',
                  isActive
                    ? 'bg-[#10B981]/15 text-[#10B981] ring-1 ring-[#10B981]/30'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white',
                )
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          )
        })}
      </nav>

      {/* User & Logout footer */}
      <div className="border-t border-slate-800 p-3">
        <div
          className={cn(
            'mb-2 flex items-center gap-2.5 rounded-xl bg-[#020617]/60 p-2.5',
            collapsed && 'justify-center',
          )}
        >
          <Avatar name={user.fullName} size="sm" status="verified" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-white">
                {user.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {user.organizationName}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          title={collapsed ? 'Logout' : undefined}
          className={cn(
            'flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-red-500/15 hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]',
            collapsed && 'justify-center px-2',
          )}
        >
          <LogOut className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </aside>
  )
}

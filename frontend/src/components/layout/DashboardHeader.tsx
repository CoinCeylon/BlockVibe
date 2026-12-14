import { Bell, BookOpen, Menu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useAuth } from '../../hooks/useAuth'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { DemoWalkthroughModal } from '../common/DemoWalkthroughModal'
import { IntegrationModeBadge } from '../integration/IntegrationModeBadge'
import { NotificationPanel } from '../notifications/NotificationPanel'
import { GlobalSearch } from '../search/GlobalSearch'
import { OrganizationSelector } from '../auth/OrganizationSelector'
import { Breadcrumbs } from './Breadcrumbs'
import type { BreadcrumbItem } from './Breadcrumbs'
import { ProfileDropdown } from './ProfileDropdown'

export interface DashboardHeaderProps {
  title: string
  breadcrumbs: BreadcrumbItem[]
  onOpenMobileMenu: () => void
}

export function DashboardHeader({
  title,
  breadcrumbs,
  onOpenMobileMenu,
}: DashboardHeaderProps) {
  const { user, activeOrganization } = useAuth()
  const { isDemoMode } = useIntegrationMode()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [demoGuideOpen, setDemoGuideOpen] = useState(false)
  const notificationRef = useRef<HTMLDivElement>(null)
  const sessionScopeKey = `${user?.id ?? 'anon'}:${activeOrganization?.organizationId ?? 'no-org'}`

  useEscapeKey(notificationsOpen, () => setNotificationsOpen(false))

  useEffect(() => {
    if (!notificationsOpen) {
      return
    }
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [notificationsOpen])

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: mobile trigger + breadcrumbs & title */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] p-2 text-[#0F172A] hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="min-w-0">
            <Breadcrumbs items={breadcrumbs} />
            <h1 className="truncate text-base font-bold tracking-tight text-[#0F172A] sm:text-lg">
              {title}
            </h1>
          </div>
        </div>

        {/* Right: global search, organization context, mode badge, demo guide, notifications, profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <GlobalSearch key={`search-${sessionScopeKey}`} />

          <OrganizationSelector />

          <IntegrationModeBadge className="hidden sm:inline-flex" />

          {isDemoMode ? (
            <button
              type="button"
              onClick={() => setDemoGuideOpen(true)}
              aria-label="Open Demo Walkthrough Guide"
              className="hidden cursor-pointer items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#10B981] hover:bg-emerald-50/40 md:inline-flex"
            >
              <BookOpen className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
              <span>Demo Guide</span>
            </button>
          ) : null}

          {/* Notification interface */}
          <div ref={notificationRef} className="relative">
            <button
              type="button"
              onClick={() => setNotificationsOpen((prev) => !prev)}
              aria-expanded={notificationsOpen}
              aria-label="Notifications"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            </button>

            {notificationsOpen && (
              <NotificationPanel
                key={`noti-${sessionScopeKey}`}
                onClose={() => setNotificationsOpen(false)}
              />
            )}
          </div>

          <ProfileDropdown />
        </div>
      </div>
      <DemoWalkthroughModal
        isOpen={demoGuideOpen}
        onClose={() => setDemoGuideOpen(false)}
      />
    </header>
  )
}

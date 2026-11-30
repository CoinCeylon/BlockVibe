import { Bell, BookOpen, Menu, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useIntegrationMode } from '../../hooks/useIntegrationMode'
import { DemoWalkthroughModal } from '../common/DemoWalkthroughModal'
import { IntegrationModeBadge } from '../integration/IntegrationModeBadge'
import { Badge } from '../ui'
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
  const { isDemoMode } = useIntegrationMode()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [demoGuideOpen, setDemoGuideOpen] = useState(false)
  const notificationRef = useRef<HTMLDivElement>(null)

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

        {/* Right: search placeholder, demo badge, notifications, profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Search clearly marked as unavailable until implemented */}
          <div
            title="Global workspace search requires backend indexing"
            className="hidden items-center gap-2 rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#64748B] xl:flex"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              disabled
              aria-label="Global workspace search"
              placeholder="Use module table filters..."
              className="w-48 cursor-not-allowed bg-transparent text-xs text-slate-400 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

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
              <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Notifications
                  </p>
                  <Badge variant="neutral" size="sm">
                    Demo Mode
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                  Live tender alerts, Midnight proof events and Cardano escrow
                  settlement notifications are not connected yet.
                </p>
              </div>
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

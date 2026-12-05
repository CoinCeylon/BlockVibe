import { useState } from 'react'
import type { ReactNode } from 'react'
import type { BreadcrumbItem } from './Breadcrumbs'
import { DashboardHeader } from './DashboardHeader'
import { MobileNavigation } from './MobileNavigation'
import { Sidebar } from './Sidebar'

export interface DashboardLayoutProps {
  title: string
  subtitle?: string
  breadcrumbs: BreadcrumbItem[]
  actions?: ReactNode
  children: ReactNode
}

export function DashboardLayout({
  title,
  subtitle,
  breadcrumbs,
  actions,
  children,
}: DashboardLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      />

      <MobileNavigation
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          title={title}
          breadcrumbs={breadcrumbs}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {(subtitle || actions) && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
              {subtitle && (
                <p className="max-w-2xl text-sm text-[#64748B]">{subtitle}</p>
              )}
              {actions && (
                <div className="flex flex-wrap items-center gap-2.5">
                  {actions}
                </div>
              )}
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  )
}

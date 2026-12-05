import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../constants/routes'
import { Logo } from '../common'
import { AuthVisual } from './AuthVisual'

export interface AuthLayoutProps {
  children: ReactNode
  maxWidthClass?: string
}

export function AuthLayout({
  children,
  maxWidthClass = 'max-w-md',
}: AuthLayoutProps) {
  return (
    <div className="grid min-h-screen bg-[#F8FAFC] lg:grid-cols-12">
      <div className="lg:col-span-5 lg:grid">
        <AuthVisual />
      </div>

      <div className="flex flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12 lg:py-10">
        <div className="flex items-center justify-between">
          <Link
            to={ROUTES.HOME}
            className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] lg:hidden"
          >
            <Logo theme="light" size="md" />
          </Link>
          <Link
            to={ROUTES.HOME}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>

        <main className="mx-auto flex w-full flex-1 items-center justify-center py-8">
          <div className={`w-full ${maxWidthClass}`}>{children}</div>
        </main>

        <footer className="text-center text-xs text-[#64748B]">
          FairTender · UniHack 2026 Frontend Demo Authentication
        </footer>
      </div>
    </div>
  )
}

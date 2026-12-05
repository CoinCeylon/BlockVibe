import { ArrowLeft, CheckCircle2, Layers } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../constants/routes'
import { Badge, Button, Card } from '../ui'
import { Logo } from './Logo'

export interface PlaceholderPageProps {
  routeBadge: string
  title: string
  description: string
  icon: LucideIcon
  plannedModules: string[]
  phaseNote?: string
}

const WORKSPACE_QUICK_LINKS = [
  { label: 'Login', to: ROUTES.LOGIN },
  { label: 'Register', to: ROUTES.REGISTER },
  { label: 'Buyer Dashboard', to: ROUTES.BUYER_DASHBOARD },
  { label: 'Supplier Dashboard', to: ROUTES.SUPPLIER_DASHBOARD },
  { label: 'Auditor Dashboard', to: ROUTES.AUDITOR_DASHBOARD },
]

export function PlaceholderPage({
  routeBadge,
  title,
  description,
  icon: Icon,
  plannedModules,
  phaseNote = 'This route is scaffolded for upcoming development phases. Backend, AI and blockchain services are not connected yet.',
}: PlaceholderPageProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to={ROUTES.HOME} className="focus-visible:outline-none">
            <Logo theme="light" size="md" />
          </Link>
          <Link to={ROUTES.HOME}>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Back to Home
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 items-center px-4 py-12 sm:px-6 lg:px-8">
        <Card variant="elevated" padding="lg" className="w-full">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-6">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F172A] text-[#10B981]">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <Badge variant="blue" size="sm">
                    {routeBadge}
                  </Badge>
                  <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A]">
                    {title}
                  </h1>
                </div>
              </div>
              <Badge variant="amber" size="md" dot>
                Placeholder Route
              </Badge>
            </div>

            <p className="text-base leading-relaxed text-[#64748B]">
              {description}
            </p>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-5">
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                <Layers className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                <span>Planned Capabilities for This Workspace</span>
              </div>
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {plannedModules.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-[#64748B]"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="rounded-lg border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs leading-relaxed text-[#2563EB]">
              {phaseNote}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#64748B]">
                  Preview Routes:
                </span>
                {WORKSPACE_QUICK_LINKS.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#10B981] hover:text-[#059669]"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
              <Link to={ROUTES.HOME}>
                <Button variant="primary" size="sm">
                  Return to Landing Page
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      </main>
    </div>
  )
}

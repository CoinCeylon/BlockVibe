import { ExternalLink, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  FOOTER_PORTAL_LINKS,
  FOOTER_PRODUCT_LINKS,
  GITHUB_REPOSITORY_URL,
} from '../../constants/navigation'
import { ROUTES } from '../../constants/routes'
import { useSectionNavigation } from '../../hooks/useSectionNavigation'
import { Logo } from '../common'
import { Badge } from '../ui'

export function Footer() {
  const handleSectionLink = useSectionNavigation()

  return (
    <footer className="border-t border-slate-800 bg-[#020617] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Brand Column */}
          <div className="space-y-4 lg:col-span-1">
            <Link
              to={ROUTES.HOME}
              className="inline-block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              <Logo theme="dark" size="md" showSubtitle />
            </Link>
            <p className="text-sm leading-relaxed text-slate-400">
              Private Quotations. Verifiable Decisions. Secure Payments.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="darkSurface" size="sm">
                UniHack 2026
              </Badge>
              <Badge
                variant="navy"
                size="sm"
                className="border-slate-700 bg-slate-900 text-slate-300"
              >
                BlockVibe Project
              </Badge>
            </div>
          </div>

          {/* Product Navigation */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Product
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_PRODUCT_LINKS.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => handleSectionLink(item.href)}
                    className="cursor-pointer text-sm text-slate-400 transition-colors hover:text-[#10B981]"
                  >
                    {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Portal Routes */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Workspaces
            </h3>
            <ul className="mt-4 space-y-2.5">
              {FOOTER_PORTAL_LINKS.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.href}
                    className="text-sm text-slate-400 transition-colors hover:text-[#10B981]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Technology & Repository */}
          <div>
            <h3 className="text-xs font-semibold tracking-wider text-white uppercase">
              Technology &amp; Source
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-400">
              <li className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#10B981]"
                  aria-hidden="true"
                />
                <span>Midnight · Zero-Knowledge Privacy</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#2563EB]"
                  aria-hidden="true"
                />
                <span>Cardano · Smart Contract Escrow</span>
              </li>
              <li className="pt-2">
                <a
                  href={GITHUB_REPOSITORY_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#0F172A] px-3 py-2 text-xs font-medium text-white transition-colors hover:border-[#10B981]/60 hover:text-[#10B981]"
                >
                  <span>GitHub Repository</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-slate-800/90 pt-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>
            &copy; {new Date().getFullYear()} FairTender (BlockVibe). Developed
            for UniHack 2026.
          </p>
          <p>
            Privacy-preserving procurement architecture · Frontend prototype
          </p>
        </div>
      </div>
    </footer>
  )
}

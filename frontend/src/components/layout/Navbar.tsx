import { Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { NAVBAR_LINKS } from '../../constants/navigation'
import { ROUTES } from '../../constants/routes'
import { useEscapeKey } from '../../hooks/useEscapeKey'
import { useSectionNavigation } from '../../hooks/useSectionNavigation'
import { Logo } from '../common'
import { Button } from '../ui'

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEscapeKey(mobileMenuOpen, () => setMobileMenuOpen(false))

  const handleNavClick = useSectionNavigation(() => setMobileMenuOpen(false))

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0]/90 bg-white/95 backdrop-blur-md">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
      >
        <Link
          to={ROUTES.HOME}
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
        >
          <Logo theme="light" size="md" />
        </Link>

        {/* Desktop Links */}
        <div className="hidden items-center gap-1 md:flex">
          {NAVBAR_LINKS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNavClick(item.href)}
              className="cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-100/80 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-3 md:flex">
          <Link to={ROUTES.LOGIN}>
            <Button variant="ghost" size="sm">
              Login
            </Button>
          </Link>
          <Link to={ROUTES.REGISTER}>
            <Button variant="primary" size="sm">
              Get Started
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-menu"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-[#E2E8F0] p-2 text-[#0F172A] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] md:hidden"
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          id="mobile-navigation-menu"
          className="border-t border-[#E2E8F0] bg-white px-4 py-4 shadow-lg md:hidden"
        >
          <div className="flex flex-col gap-1">
            {NAVBAR_LINKS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item.href)}
                className="w-full cursor-pointer rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#0F172A] transition-colors hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]"
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2.5 border-t border-[#E2E8F0] pt-4">
            <Link
              to={ROUTES.LOGIN}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Button variant="outline" fullWidth>
                Login
              </Button>
            </Link>
            <Link
              to={ROUTES.REGISTER}
              onClick={() => setMobileMenuOpen(false)}
            >
              <Button variant="primary" fullWidth>
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}

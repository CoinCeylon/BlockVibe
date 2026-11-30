import { ArrowRight, ChevronDown, Lock, ShieldCheck, Vault } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../constants/routes'
import { HeroDashboardPreview } from '../dashboard/HeroDashboardPreview'
import { Badge, Button } from '../ui'

export function HeroSection() {
  const handleExploreClick = () => {
    document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative overflow-hidden border-b border-[#E2E8F0] bg-[#F8FAFC] py-16 sm:py-20 lg:py-24"
    >
      {/* Subtle architectural grid backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#e2e8f080_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f080_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_20%,#000_65%,transparent_100%)]"
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
        {/* Left column: Value proposition */}
        <div className="lg:col-span-6">
          <Badge variant="emerald" size="md" dot className="mb-5">
            UniHack 2026 · Privacy-Preserving Procurement
          </Badge>

          <h1
            id="hero-heading"
            className="text-4xl font-bold tracking-tight text-[#0F172A] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]"
          >
            Procurement Built on Trust.{' '}
            <span className="text-[#059669]">Powered by Blockchain.</span>
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-[#64748B] sm:text-lg">
            A privacy-preserving procurement platform that enables organizations
            to manage confidential quotations, verify supplier eligibility and
            secure payments through blockchain technology.
          </p>

          <p className="mt-3 text-sm font-semibold tracking-wide text-[#0F172A]">
            Private Quotations. Verifiable Decisions. Secure Payments.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link to={ROUTES.REGISTER}>
              <Button
                variant="primary"
                size="lg"
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Get Started
              </Button>
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={handleExploreClick}
              rightIcon={<ChevronDown className="h-4 w-4" aria-hidden="true" />}
            >
              Explore Platform
            </Button>
          </div>

          {/* Honest architecture highlights */}
          <dl className="mt-10 grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-6 sm:grid-cols-3">
            <div className="flex items-start gap-2.5">
              <Lock
                className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                aria-hidden="true"
              />
              <div>
                <dt className="text-xs font-semibold text-[#0F172A]">
                  Sealed Bids
                </dt>
                <dd className="text-xs text-[#64748B]">
                  Confidential before close
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                aria-hidden="true"
              />
              <div>
                <dt className="text-xs font-semibold text-[#0F172A]">
                  Midnight ZK
                </dt>
                <dd className="text-xs text-[#64748B]">
                  Private eligibility checks
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Vault
                className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                aria-hidden="true"
              />
              <div>
                <dt className="text-xs font-semibold text-[#0F172A]">
                  Cardano Escrow
                </dt>
                <dd className="text-xs text-[#64748B]">
                  Milestone-locked funds
                </dd>
              </div>
            </div>
          </dl>
        </div>

        {/* Right column: Original UI dashboard preview */}
        <div className="lg:col-span-6">
          <HeroDashboardPreview />
        </div>
      </div>
    </section>
  )
}

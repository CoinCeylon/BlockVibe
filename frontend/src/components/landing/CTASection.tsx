import { ArrowRight, LogIn } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../constants/routes'
import { Button } from '../ui'

export function CTASection() {
  return (
    <section
      aria-labelledby="cta-heading"
      className="bg-[#F8FAFC] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-[#0F172A] px-6 py-14 text-center text-white shadow-xl sm:px-12 sm:py-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.16),transparent_50%)]"
          />

          <div className="relative mx-auto max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-[#10B981] uppercase">
              Ready to Explore FairTender
            </p>
            <h2
              id="cta-heading"
              className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl"
            >
              Bring Verifiable Privacy and Escrow Security to Your Procurement
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-300">
              Preview the buyer, supplier and auditor workflows or register your
              organization to follow upcoming UniHack 2026 milestones.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link to={ROUTES.REGISTER}>
                <Button
                  variant="primary"
                  size="lg"
                  rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                >
                  Create an Account
                </Button>
              </Link>
              <Link to={ROUTES.LOGIN}>
                <Button
                  variant="outlineLight"
                  size="lg"
                  leftIcon={<LogIn className="h-4 w-4" aria-hidden="true" />}
                >
                  Login to Workspace
                </Button>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 border-t border-slate-800 pt-6 text-xs text-slate-400">
              <span>Explore Role Previews:</span>
              <Link
                to={ROUTES.BUYER_DASHBOARD}
                className="font-medium text-slate-200 underline-offset-4 hover:text-[#10B981] hover:underline"
              >
                Buyer Dashboard
              </Link>
              <Link
                to={ROUTES.SUPPLIER_DASHBOARD}
                className="font-medium text-slate-200 underline-offset-4 hover:text-[#10B981] hover:underline"
              >
                Supplier Dashboard
              </Link>
              <Link
                to={ROUTES.AUDITOR_DASHBOARD}
                className="font-medium text-slate-200 underline-offset-4 hover:text-[#10B981] hover:underline"
              >
                Auditor Dashboard
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

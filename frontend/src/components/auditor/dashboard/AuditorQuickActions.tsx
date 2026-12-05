import {
  ArrowRight,
  FileCheck2,
  FileSearch,
  ShieldCheck,
  Vault,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { ROUTES } from '../../../constants/routes'
import { Card } from '../../ui/Card'

const AUDITOR_ACTIONS = [
  {
    title: 'Procurement Records',
    description: 'Inspect tender rules, evaluations, and contract awards',
    href: ROUTES.AUDITOR_PROCUREMENT_RECORDS,
    icon: FileSearch,
  },
  {
    title: 'Verification Records',
    description: 'Audit eligibility outcomes without private attributes',
    href: ROUTES.AUDITOR_VERIFICATION_RECORDS,
    icon: ShieldCheck,
  },
  {
    title: 'Escrow Transactions',
    description: 'Inspect funding, releases, refunds, and tx references',
    href: ROUTES.AUDITOR_ESCROW_TRANSACTIONS,
    icon: Vault,
  },
  {
    title: 'Audit Reports',
    description: 'Compile print-ready assurance reports & CSV exports',
    href: ROUTES.AUDITOR_REPORTS,
    icon: FileCheck2,
  },
]

export function AuditorQuickActions() {
  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Auditor Modules
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        Read-only procurement oversight workspaces
      </p>

      <div className="mt-4 space-y-2.5">
        {AUDITOR_ACTIONS.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.title}
              to={item.href}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3 transition hover:border-[#10B981] hover:bg-emerald-50/30"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-[#10B981]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B]">{item.description}</p>
                </div>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[#64748B]"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </div>
    </Card>
  )
}

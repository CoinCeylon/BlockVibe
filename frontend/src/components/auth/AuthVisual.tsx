import { Lock, ShieldCheck, Vault } from 'lucide-react'
import { Logo } from '../common'
import { Badge } from '../ui'

const SECURITY_PILLARS = [
  {
    title: 'Confidential Quotations',
    description:
      'Sealed supplier proposals prevent premature price leaks before tender closing.',
    icon: Lock,
  },
  {
    title: 'Midnight ZK Eligibility',
    description:
      'Prove supplier compliance and licensing without exposing proprietary records.',
    icon: ShieldCheck,
  },
  {
    title: 'Cardano Smart Escrow',
    description:
      'Approved tender funds remain locked until delivery milestones are verified.',
    icon: Vault,
  },
]

export function AuthVisual() {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0F172A] p-10 text-white lg:flex xl:p-14">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(16,185,129,0.16),transparent_48%),radial-gradient(circle_at_bottom_right,rgba(37,99,235,0.14),transparent_50%)]"
      />

      <div className="relative z-10">
        <Logo theme="dark" size="lg" showSubtitle />
        <Badge variant="darkSurface" size="md" dot className="mt-8">
          Simulated Demo Authentication
        </Badge>
        <h2 className="mt-5 text-3xl font-bold tracking-tight text-white xl:text-4xl">
          Private Quotations. Verifiable Decisions. Secure Payments.
        </h2>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
          Access role-specific FairTender procurement workspaces for Purchasing
          Organizations, Suppliers and Independent Auditors.
        </p>
      </div>

      <div className="relative z-10 my-8 space-y-3.5">
        {SECURITY_PILLARS.map((pillar) => {
          const Icon = pillar.icon
          return (
            <div
              key={pillar.title}
              className="flex items-start gap-3.5 rounded-2xl border border-slate-800 bg-[#020617]/70 p-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-[#10B981]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  {pillar.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {pillar.description}
                </p>
              </div>
            </div>
          )
        })}
      </div>

      <p className="relative z-10 text-xs text-slate-400">
        UniHack 2026 · Frontend prototype with simulated authentication only. No
        live blockchain wallets or production APIs are connected in this phase.
      </p>
    </aside>
  )
}

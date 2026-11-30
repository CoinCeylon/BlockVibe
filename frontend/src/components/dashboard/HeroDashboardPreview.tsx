import { Cpu, Lock, ShieldCheck, Vault } from 'lucide-react'
import { ILLUSTRATIVE_HERO_TENDER } from '../../data/landingData'
import { formatCurrency } from '../../utils/format'
import { StatusBadge } from '../common'
import { Badge } from '../ui'

export function HeroDashboardPreview() {
  const tender = ILLUSTRATIVE_HERO_TENDER

  return (
    <div
      aria-label="Illustrative FairTender procurement dashboard preview"
      className="rounded-2xl border border-slate-800 bg-[#0F172A] p-4 text-white shadow-2xl sm:p-5"
    >
      {/* Window chrome & illustrative label */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-slate-700" aria-hidden="true" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" aria-hidden="true" />
          <span className="ml-2 text-xs font-medium text-slate-400">
            FairTender · Tender Overview
          </span>
        </div>
        <Badge variant="darkSurface" size="sm">
          Illustrative Preview
        </Badge>
      </div>

      {/* Tender header summary */}
      <div className="rounded-xl border border-slate-800 bg-[#020617]/70 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-semibold text-[#10B981]">
                {tender.referenceId}
              </span>
              <span className="text-xs text-slate-500">•</span>
              <span className="text-xs text-slate-400">{tender.organization}</span>
            </div>
            <h3 className="mt-1 text-base font-semibold text-white">
              {tender.title}
            </h3>
          </div>
          <StatusBadge status={tender.status} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-800/90 bg-[#0F172A]/90 p-3">
            <p className="text-[11px] font-medium text-slate-400">
              Budget Ceiling
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {formatCurrency(tender.budgetCeilingLkr)}
            </p>
          </div>
          <div className="rounded-lg border border-slate-800/90 bg-[#0F172A]/90 p-3">
            <p className="text-[11px] font-medium text-slate-400">
              Sealed Quotations
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {tender.sealedSubmissions} Encrypted Bids
            </p>
          </div>
          <div className="col-span-2 rounded-lg border border-slate-800/90 bg-[#0F172A]/90 p-3 sm:col-span-1">
            <p className="text-[11px] font-medium text-slate-400">
              Evaluation Rule
            </p>
            <p className="mt-1 text-sm font-semibold text-[#10B981]">
              Lowest Qualified Price
            </p>
          </div>
        </div>
      </div>

      {/* Verification & Escrow status strip */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-[#10B981]">
            <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">
                Midnight Verification
              </p>
              <StatusBadge status={tender.midnightProofStatus} />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Tax &amp; compliance criteria proven without exposing raw financials.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#020617]/60 p-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 text-blue-400">
            <Vault className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-white">
                Cardano Escrow
              </p>
              <StatusBadge status={tender.cardanoEscrowStatus} />
            </div>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Funds held in escrow contract until verified delivery confirmation.
            </p>
          </div>
        </div>
      </div>

      {/* AI document check banner */}
      <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2.5 text-xs text-slate-300">
        <Cpu className="h-4 w-4 shrink-0 text-[#2563EB]" aria-hidden="true" />
        <span className="truncate">{tender.aiCheckSummary}</span>
      </div>

      {/* Sealed quotations mini table */}
      <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-[#020617]/50">
        <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Lock className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            Confidential Bid Evaluation Matrix
          </span>
          <span className="text-[11px] text-slate-400">Sample Data</span>
        </div>
        <div className="divide-y divide-slate-800/80">
          {tender.quotations.map((row) => (
            <div
              key={row.supplierAlias}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <div>
                <p className="font-medium text-white">{row.supplierAlias}</p>
                <p className="text-[11px] text-slate-400">
                  {row.submittedAt} · {row.aiCompleteness}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={row.eligibilityStatus} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

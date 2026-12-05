import {
  CheckCircle2,
  Clock,
  Landmark,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react'
import type { EscrowRecord } from '../../types/escrow'
import { formatLkr } from '../../utils/tenderFormatters'
import { formatTada } from '../../utils/transactionFormatters'
import { Card } from '../ui/Card'

interface EscrowStatsProps {
  escrows: EscrowRecord[]
}

export function EscrowStats({ escrows }: EscrowStatsProps) {
  const totalAwardedLkr = escrows.reduce(
    (sum, e) => sum + e.contractAmountLkr,
    0,
  )
  const awaitingFunding = escrows.filter(
    (e) => e.status === 'Awaiting Funding' || e.status === 'Failed',
  )
  const activeFunded = escrows.filter((e) =>
    [
      'Funded',
      'Funding Pending',
      'Awaiting Delivery',
      'Delivery Confirmed',
      'Release Pending',
    ].includes(e.status),
  )
  const released = escrows.filter((e) => e.status === 'Released')
  const refunded = escrows.filter((e) => e.status === 'Refunded')

  const cards = [
    {
      label: 'Total Awarded Value (LKR)',
      value: formatLkr(totalAwardedLkr),
      subtext: `${escrows.length} linked contract escrow(s)`,
      icon: Landmark,
      tone: 'text-[#0F172A] bg-[#0F172A]/5',
    },
    {
      label: 'Awaiting Funding',
      value: `${awaitingFunding.length}`,
      subtext: formatTada(
        awaitingFunding.reduce((sum, e) => sum + e.settlementAmountTada, 0),
      ),
      icon: Clock,
      tone: 'text-amber-700 bg-amber-50',
    },
    {
      label: 'Active Funded Escrows',
      value: `${activeFunded.length}`,
      subtext: formatTada(
        activeFunded.reduce((sum, e) => sum + e.settlementAmountTada, 0),
      ),
      icon: ShieldCheck,
      tone: 'text-[#2563EB] bg-blue-50',
    },
    {
      label: 'Released Payments',
      value: `${released.length}`,
      subtext: formatTada(
        released.reduce((sum, e) => sum + e.settlementAmountTada, 0),
      ),
      icon: CheckCircle2,
      tone: 'text-[#059669] bg-emerald-50',
    },
    {
      label: 'Refunded Payments',
      value: `${refunded.length}`,
      subtext: formatTada(
        refunded.reduce((sum, e) => sum + e.settlementAmountTada, 0),
      ),
      icon: RotateCcw,
      tone: 'text-[#64748B] bg-[#F8FAFC]',
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {cards.map((item) => {
        const Icon = item.icon
        return (
          <Card key={item.label} padding="sm" className="border-[#E2E8F0] bg-white">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-medium text-[#64748B]">{item.label}</p>
                <p className="mt-1.5 text-lg font-bold text-[#0F172A]">
                  {item.value}
                </p>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {item.subtext}
                </p>
              </div>
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.tone}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </Card>
        )
      })}
    </div>
  )
}

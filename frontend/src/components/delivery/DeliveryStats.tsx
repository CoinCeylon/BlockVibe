import {
  CheckCircle2,
  Clock,
  Package,
  SearchCheck,
  XCircle,
} from 'lucide-react'
import type { DeliveryRecord } from '../../types/delivery'
import { Card } from '../ui/Card'

interface DeliveryStatsProps {
  deliveries: DeliveryRecord[]
  role: 'buyer' | 'supplier'
}

export function DeliveryStats({ deliveries, role }: DeliveryStatsProps) {
  const awaitingPrep = deliveries.filter((d) =>
    ['Awaiting Preparation', 'Preparing', 'Draft'].includes(d.status),
  ).length
  const awaitingInspection = deliveries.filter((d) =>
    ['Submitted', 'Awaiting Inspection', 'Under Inspection'].includes(d.status),
  ).length
  const accepted = deliveries.filter((d) => d.status === 'Accepted').length
  const rejected = deliveries.filter((d) =>
    ['Rejected', 'Correction Required'].includes(d.status),
  ).length
  const completed = deliveries.filter((d) => d.status === 'Completed').length

  const cards = [
    {
      label: role === 'supplier' ? 'Awarded Deliveries' : 'Expected Deliveries',
      value: deliveries.length,
      subtext: `${awaitingPrep} awaiting preparation/submission`,
      icon: Package,
      tone: 'text-[#0F172A] bg-[#0F172A]/5',
    },
    {
      label:
        role === 'supplier' ? 'Submitted for Inspection' : 'Awaiting Inspection',
      value: awaitingInspection,
      subtext: 'Requires buyer verification',
      icon: SearchCheck,
      tone: 'text-[#2563EB] bg-blue-50',
    },
    {
      label: 'Accepted Deliveries',
      value: accepted,
      subtext: 'Cleared for escrow settlement',
      icon: CheckCircle2,
      tone: 'text-[#059669] bg-emerald-50',
    },
    {
      label: 'Rejected / Corrections',
      value: rejected,
      subtext: 'Payout release blocked',
      icon: XCircle,
      tone: 'text-red-700 bg-red-50',
    },
    {
      label: 'Completed Contracts',
      value: completed,
      subtext: 'Settled & closed',
      icon: Clock,
      tone: 'text-[#059669] bg-emerald-50',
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
                <p className="mt-1.5 text-2xl font-bold text-[#0F172A]">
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

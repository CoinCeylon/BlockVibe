import { AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import type { TenderClosureChecklistItem } from '../../../types/tender'
import { cn } from '../../../utils/cn'

export interface TenderClosureChecklistProps {
  items: TenderClosureChecklistItem[]
}

export function TenderClosureChecklist({ items }: TenderClosureChecklistProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-[#0F172A]">
        Closure Readiness Checklist
      </p>
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const isPassed = item.status === 'passed'
          const isPendingApi = item.status === 'pending_api'
          return (
            <li
              key={item.key}
              className={cn(
                'flex items-start gap-2.5 rounded-xl border p-3 text-xs',
                isPassed
                  ? 'border-emerald-200 bg-emerald-50/70 text-[#0F172A]'
                  : isPendingApi
                    ? 'border-blue-200 bg-blue-50/70 text-blue-950'
                    : 'border-amber-200 bg-amber-50/70 text-amber-950',
              )}
            >
              {isPassed ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                  aria-hidden="true"
                />
              ) : isPendingApi ? (
                <Clock
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB]"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold leading-snug">{item.label}</p>
                <p className="text-[11px] opacity-85">{item.detail}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

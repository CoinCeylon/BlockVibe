import { CheckCircle2, Circle } from 'lucide-react'
import type { EscrowRecord } from '../../types/escrow'
import { buildEscrowLifecycleStages } from '../../utils/escrowStateMachine'
import { formatDateTime } from '../../utils/tenderFormatters'
import { Card } from '../ui/Card'

interface EscrowProgressTimelineProps {
  escrow: EscrowRecord
}

export function EscrowProgressTimeline({
  escrow,
}: EscrowProgressTimelineProps) {
  const stages = buildEscrowLifecycleStages(escrow)

  return (
    <Card padding="md" className="border-[#E2E8F0] bg-white">
      <h3 className="text-base font-semibold text-[#0F172A]">
        Escrow Lifecycle Timeline
      </h3>
      <p className="mt-0.5 text-xs text-[#64748B]">
        End-to-end payment protection progression from contract award through
        delivery-gated release.
      </p>

      <ol className="mt-4 space-y-3">
        {stages.map((stage, index) => (
          <li key={stage.key} className="relative flex gap-3 pb-3 last:pb-0">
            {index < stages.length - 1 ? (
              <span
                aria-hidden="true"
                className={`absolute top-6 left-[11px] h-full w-0.5 ${
                  stage.completed ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                }`}
              />
            ) : null}
            <div className="relative z-10 mt-0.5 shrink-0 bg-white">
              {stage.completed ? (
                <CheckCircle2
                  className="h-6 w-6 text-[#10B981]"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-6 w-6 text-[#CBD5E1]"
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p
                  className={`text-sm font-semibold ${
                    stage.completed ? 'text-[#0F172A]' : 'text-[#64748B]'
                  }`}
                >
                  {stage.label}
                </p>
                {stage.timestamp ? (
                  <span className="text-[11px] text-[#64748B]">
                    {formatDateTime(stage.timestamp)}
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                {stage.description}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

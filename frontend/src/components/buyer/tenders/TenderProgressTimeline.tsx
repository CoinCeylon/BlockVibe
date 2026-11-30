import { CheckCircle2, Circle } from 'lucide-react'
import type { TenderProgressStages } from '../../../types/tender'
import { cn } from '../../../utils/cn'
import { Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface TenderProgressTimelineProps {
  progress: TenderProgressStages
}

const STAGES: Array<{ key: keyof TenderProgressStages; label: string }> = [
  { key: 'draftCreated', label: 'Draft created' },
  { key: 'tenderPublished', label: 'Tender published' },
  { key: 'quotationsReceived', label: 'Quotations received' },
  { key: 'submissionClosed', label: 'Submission closed' },
  { key: 'evaluationCompleted', label: 'Evaluation completed' },
  { key: 'supplierAwarded', label: 'Supplier awarded' },
  { key: 'paymentSecured', label: 'Payment secured' },
  { key: 'deliveryCompleted', label: 'Delivery completed' },
]

export function TenderProgressTimeline({
  progress,
}: TenderProgressTimelineProps) {
  const completedCount = STAGES.filter((s) => progress[s.key]).length

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardHeader className="mb-0">
          <CardTitle>Procurement Lifecycle Progress</CardTitle>
          <CardDescription>
            Stages are marked completed only when the corresponding demo state
            is active
          </CardDescription>
        </CardHeader>
        <span className="rounded-lg bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F172A]">
          {completedCount} / {STAGES.length} Stages Completed
        </span>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STAGES.map((stage, index) => {
          const isCompleted = progress[stage.key]
          return (
            <li
              key={stage.key}
              className={cn(
                'flex items-center gap-2.5 rounded-xl border p-3 text-xs',
                isCompleted
                  ? 'border-emerald-200 bg-emerald-50/70 text-[#0F172A]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]',
              )}
            >
              {isCompleted ? (
                <CheckCircle2
                  className="h-4.5 w-4.5 shrink-0 text-[#10B981]"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="h-4.5 w-4.5 shrink-0 text-slate-300"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-mono text-[10px] text-[#64748B]">
                  STAGE 0{index + 1}
                </p>
                <p className="font-semibold">{stage.label}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

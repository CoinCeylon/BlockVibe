import { CheckCircle2, Circle } from 'lucide-react'
import type { QuotationProgressStages } from '../../../types/quotation'
import { cn } from '../../../utils/cn'
import { Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface QuotationProgressTimelineProps {
  progress: QuotationProgressStages
}

const TIMELINE_STAGES: Array<{
  key: keyof QuotationProgressStages
  label: string
}> = [
  { key: 'draftCreated', label: 'Draft created' },
  { key: 'quotationSubmitted', label: 'Quotation submitted' },
  { key: 'deadlineReached', label: 'Submission deadline reached' },
  { key: 'aiDocumentAnalysis', label: 'AI document analysis' },
  { key: 'midnightVerification', label: 'Midnight eligibility verification' },
  { key: 'tenderEvaluation', label: 'Tender evaluation' },
  { key: 'supplierSelection', label: 'Supplier selection' },
  { key: 'contractAward', label: 'Contract award' },
  { key: 'paymentSettlement', label: 'Payment settlement' },
]

export function QuotationProgressTimeline({
  progress,
}: QuotationProgressTimelineProps) {
  const completedCount = TIMELINE_STAGES.filter((s) => progress[s.key]).length

  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardHeader className="mb-0">
          <CardTitle>Quotation Lifecycle Progress</CardTitle>
          <CardDescription>
            Stages remain pending until the corresponding workflow action
            actually occurs
          </CardDescription>
        </CardHeader>
        <span className="rounded-lg bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F172A]">
          {completedCount} / {TIMELINE_STAGES.length} Stages Completed
        </span>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {TIMELINE_STAGES.map((stage, index) => {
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

import { AlertCircle, CheckCircle2, Circle, Sparkles } from 'lucide-react'
import type {
  AnalysisProcessingStages,
  DocumentAnalysisStatus,
} from '../../../types/analysis'
import { cn } from '../../../utils/cn'
import { Badge, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface AnalysisProgressProps {
  stages: AnalysisProcessingStages
  status: DocumentAnalysisStatus
  errorMessage?: string
}

const PROCESSING_STEPS: Array<{
  key: keyof AnalysisProcessingStages
  label: string
}> = [
  { key: 'documentSelected', label: 'Document selected' },
  { key: 'documentProcessing', label: 'Document processing' },
  { key: 'textExtraction', label: 'Text extraction' },
  { key: 'structuredInfoExtraction', label: 'Structured info extraction' },
  { key: 'requirementComparison', label: 'Requirement comparison' },
  { key: 'humanReviewRequired', label: 'Human review required' },
  { key: 'reviewCompleted', label: 'Review completed' },
]

export function AnalysisProgress({
  stages,
  status,
  errorMessage,
}: AnalysisProgressProps) {
  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardHeader className="mb-0">
          <CardTitle>Simulated AI Processing Pipeline</CardTitle>
          <CardDescription>
            Demonstration workflow only — no external OCR or live LLM engine is
            connected in Phase 6
          </CardDescription>
        </CardHeader>

        <Badge
          variant="amber"
          size="sm"
          icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}
        >
          Simulated Demo Pipeline
        </Badge>
      </div>

      {status === 'Failed' && errorMessage && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
        {PROCESSING_STEPS.map((step, index) => {
          const isComplete = stages[step.key]
          return (
            <li
              key={step.key}
              className={cn(
                'flex items-start gap-2 rounded-xl border p-2.5 text-xs',
                isComplete
                  ? 'border-emerald-200 bg-emerald-50/70 text-[#0F172A]'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]',
              )}
            >
              {isComplete ? (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
                  aria-hidden="true"
                />
              ) : (
                <Circle
                  className="mt-0.5 h-4 w-4 shrink-0 text-slate-300"
                  aria-hidden="true"
                />
              )}
              <div>
                <p className="font-mono text-[10px] text-[#64748B]">
                  0{index + 1}
                </p>
                <p className="font-medium leading-snug">{step.label}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

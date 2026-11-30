import { CheckCircle2, Clock, Sparkles } from 'lucide-react'
import type { EvaluationReadinessChecklist } from '../../../types/evaluation'
import { cn } from '../../../utils/cn'
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle } from '../../ui'

export interface EvaluationReadinessProps {
  readiness: EvaluationReadinessChecklist
  isReadyToAward: boolean
  isBusy: boolean
  onFinalizeDemoReviews?: () => void
}

const CHECKLIST_ITEMS: Array<{
  key: keyof EvaluationReadinessChecklist
  label: string
}> = [
  { key: 'submissionClosed', label: 'Tender submission closed' },
  { key: 'documentsReviewed', label: 'Required quotation documents reviewed' },
  {
    key: 'commercialConditionsEvaluated',
    label: 'Mandatory commercial conditions evaluated',
  },
  {
    key: 'eligibilityVerificationsCompleted',
    label: 'Required eligibility verifications completed',
  },
  {
    key: 'integrityChecksCompleted',
    label: 'Required quotation integrity checks completed',
  },
  {
    key: 'allValidSubmissionsIncluded',
    label: 'All valid submissions included in evaluation',
  },
]

export function EvaluationReadiness({
  readiness,
  isReadyToAward,
  isBusy,
  onFinalizeDemoReviews,
}: EvaluationReadinessProps) {
  return (
    <Card variant="default" padding="md">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <CardHeader className="mb-0">
          <CardTitle>Evaluation Readiness Checklist</CardTitle>
          <CardDescription>
            All mandatory stages must pass before contract award confirmation
          </CardDescription>
        </CardHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={isReadyToAward ? 'emerald' : 'amber'} size="md" dot>
            {isReadyToAward ? 'Ready for Award Decision' : 'Prerequisites Pending'}
          </Badge>

          {!readiness.documentsReviewed && onFinalizeDemoReviews && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              isLoading={isBusy}
              onClick={onFinalizeDemoReviews}
              leftIcon={
                <Sparkles
                  className="h-3.5 w-3.5 text-[#10B981]"
                  aria-hidden="true"
                />
              }
            >
              Demo: Finalize Pending Document Reviews
            </Button>
          )}
        </div>
      </div>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CHECKLIST_ITEMS.map((item) => {
          const done = readiness[item.key]
          return (
            <li
              key={item.key}
              className={cn(
                'flex items-center gap-2.5 rounded-xl border p-3 text-xs',
                done
                  ? 'border-emerald-200 bg-emerald-50/70 text-[#0F172A]'
                  : 'border-amber-200 bg-amber-50/60 text-amber-900',
              )}
            >
              {done ? (
                <CheckCircle2
                  className="h-4.5 w-4.5 shrink-0 text-[#10B981]"
                  aria-hidden="true"
                />
              ) : (
                <Clock
                  className="h-4.5 w-4.5 shrink-0 text-amber-600"
                  aria-hidden="true"
                />
              )}
              <span className="font-medium">{item.label}</span>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

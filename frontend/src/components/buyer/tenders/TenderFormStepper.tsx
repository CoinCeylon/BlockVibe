import { Check } from 'lucide-react'
import { cn } from '../../../utils/cn'

interface TenderFormStep {
  number: number
  label: string
}

const TENDER_FORM_STEPS: TenderFormStep[] = [
  { number: 1, label: 'Basic Info' },
  { number: 2, label: 'Requirements' },
  { number: 3, label: 'Budget & Dates' },
  { number: 4, label: 'Eligibility' },
  { number: 5, label: 'Evaluation' },
  { number: 6, label: 'Review' },
]

export interface TenderFormStepperProps {
  currentStep: number
}

export function TenderFormStepper({ currentStep }: TenderFormStepperProps) {
  return (
    <nav aria-label="Tender creation progress" className="mb-6">
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {TENDER_FORM_STEPS.map((step) => {
          const isCompleted = step.number < currentStep
          const isCurrent = step.number === currentStep

          return (
            <li
              key={step.number}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex flex-col gap-1.5"
            >
              <div
                className={cn(
                  'h-1.5 w-full rounded-full transition-colors',
                  isCompleted && 'bg-[#10B981]',
                  isCurrent && 'bg-[#0F172A]',
                  !isCompleted && !isCurrent && 'bg-[#E2E8F0]',
                )}
              />
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                    isCompleted && 'bg-[#10B981] text-white',
                    isCurrent && 'bg-[#0F172A] text-white',
                    !isCompleted && !isCurrent && 'bg-slate-200 text-[#64748B]',
                  )}
                >
                  {isCompleted ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    step.number
                  )}
                </span>
                <span
                  className={cn(
                    'truncate text-xs font-medium',
                    isCurrent ? 'text-[#0F172A]' : 'text-[#64748B]',
                  )}
                >
                  {step.label}
                </span>
              </div>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

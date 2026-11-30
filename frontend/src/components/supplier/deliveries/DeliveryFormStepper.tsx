import type { DeliveryFormStep } from '../../../hooks/useDeliveryForm'

interface DeliveryFormStepperProps {
  currentStep: DeliveryFormStep
  onStepClick?: (step: DeliveryFormStep) => void
}

const STEPS: Array<{ step: DeliveryFormStep; label: string }> = [
  { step: 1, label: '1. Contract Info' },
  { step: 2, label: '2. Delivered Items' },
  { step: 3, label: '3. Delivery Details' },
  { step: 4, label: '4. Evidence' },
  { step: 5, label: '5. Review & Submit' },
]

export function DeliveryFormStepper({
  currentStep,
  onStepClick,
}: DeliveryFormStepperProps) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {STEPS.map((item) => {
        const isCurrent = item.step === currentStep
        const isCompleted = item.step < currentStep
        return (
          <button
            key={item.step}
            type="button"
            onClick={() => onStepClick?.(item.step)}
            className={`rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
              isCurrent
                ? 'border-[#0F172A] bg-[#0F172A] text-white'
                : isCompleted
                  ? 'border-emerald-200 bg-emerald-50 text-[#059669]'
                  : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

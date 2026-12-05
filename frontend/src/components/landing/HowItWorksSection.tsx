import { ArrowRight } from 'lucide-react'
import { WORKFLOW_STEPS } from '../../data/landingData'
import { SectionHeading } from '../common'
import { Card } from '../ui'

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="border-b border-[#E2E8F0] bg-[#F8FAFC] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          headingId="how-it-works-heading"
          eyebrow="How It Works"
          title="Six Verifiable Steps From Tender to Settlement"
          description="A structured procurement lifecycle designed to protect sensitive bids while giving buyers, suppliers and auditors clear verification checkpoints."
        />

        <ol className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {WORKFLOW_STEPS.map((step, index) => {
            const Icon = step.icon
            const isLast = index === WORKFLOW_STEPS.length - 1

            return (
              <li key={step.stepNumber} className="relative flex">
                <Card
                  variant="default"
                  padding="md"
                  className="flex w-full flex-col justify-between"
                >
                  <div>
                    <div className="mb-4 flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F172A] text-white">
                        <Icon className="h-5 w-5 text-[#10B981]" aria-hidden="true" />
                      </span>
                      <span className="rounded-md bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-[#0F172A]">
                        STEP {step.stepNumber}
                      </span>
                    </div>

                    <h3 className="text-lg font-semibold text-[#0F172A]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                      {step.description}
                    </p>
                  </div>

                  {!isLast && (
                    <div className="mt-5 flex items-center gap-1.5 border-t border-[#E2E8F0] pt-3 text-xs font-medium text-[#64748B]">
                      <span>Next stage</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 text-[#10B981]"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                  {isLast && (
                    <div className="mt-5 flex items-center gap-1.5 border-t border-[#E2E8F0] pt-3 text-xs font-semibold text-[#059669]">
                      <span>Escrow settlement &amp; audit finalized</span>
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

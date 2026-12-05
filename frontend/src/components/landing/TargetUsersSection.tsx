import { TARGET_USERS } from '../../data/landingData'
import { cn } from '../../utils/cn'
import { SectionHeading } from '../common'
import { Card } from '../ui'

export function TargetUsersSection() {
  return (
    <section
      id="target-users"
      aria-labelledby="target-users-heading"
      className="border-b border-[#E2E8F0] bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          headingId="target-users-heading"
          eyebrow="Who FairTender Serves"
          title="Built for Every Stakeholder in Accountability-Critical Procurement"
          description="Whether issuing institutional tenders, submitting competitive bids or auditing public funds, each participant gets clear guarantees."
        />

        <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-6">
          {TARGET_USERS.map((item, index) => {
            const Icon = item.icon
            const isBottomRow = index >= 3

            return (
              <Card
                key={item.id}
                variant="muted"
                padding="md"
                hoverable
                className={cn(
                  'flex flex-col justify-between bg-white',
                  isBottomRow ? 'lg:col-span-3' : 'lg:col-span-2',
                  index === 4 && 'md:col-span-2 lg:col-span-3',
                )}
              >
                <div>
                  <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F172A] text-[#10B981]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-lg font-semibold text-[#0F172A]">
                    {item.group}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    {item.summary}
                  </p>
                </div>

                <p className="mt-5 border-t border-[#E2E8F0] pt-3.5 text-xs font-semibold text-[#059669]">
                  {item.benefit}
                </p>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}

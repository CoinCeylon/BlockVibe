import { PLATFORM_FEATURES } from '../../data/landingData'
import { SectionHeading } from '../common'
import { Badge, Card } from '../ui'

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="border-b border-[#E2E8F0] bg-white py-20 sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          headingId="features-heading"
          eyebrow="Platform Capabilities"
          title="Enterprise Controls Across Every Tender Stage"
          description="FairTender unifies confidential quotation intake, AI-assisted document inspection, zero-knowledge compliance and smart contract escrow in one structured workflow."
        />

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_FEATURES.map((feature) => {
            const Icon = feature.icon
            return (
              <Card
                key={feature.id}
                variant="default"
                padding="md"
                hoverable
                className="flex flex-col justify-between"
              >
                <div>
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-[#059669]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="neutral" size="sm">
                      {feature.badge}
                    </Badge>
                  </div>

                  <h3 className="text-lg font-semibold text-[#0F172A]">
                    {feature.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#64748B]">
                    {feature.description}
                  </p>
                </div>
              </Card>
            )
          })}
        </div>
      </div>
    </section>
  )
}

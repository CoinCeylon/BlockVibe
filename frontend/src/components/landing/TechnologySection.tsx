import { CheckCircle2, Cpu, Info } from 'lucide-react'
import { TECHNOLOGY_PILLARS } from '../../data/landingData'
import { SectionHeading } from '../common'
import { Badge, Card } from '../ui'

export function TechnologySection() {
  return (
    <section
      id="technology"
      aria-labelledby="technology-heading"
      className="bg-[#0F172A] py-20 text-white sm:py-24"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          headingId="technology-heading"
          theme="dark"
          eyebrow="Architecture & Trust Stack"
          title="Purpose-Built Blockchain & AI Foundations"
          description="FairTender separates confidential verification from public settlement so procurement teams never have to choose between commercial privacy and auditability."
        />

        {/* Two Blockchain Technology Cards: Midnight & Cardano */}
        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {TECHNOLOGY_PILLARS.map((pillar) => {
            const Icon = pillar.icon
            const isMidnight = pillar.id === 'midnight'

            return (
              <Card
                key={pillar.id}
                variant="dark"
                padding="lg"
                className="border-slate-800 bg-[#020617]/75"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div
                      className={
                        isMidnight
                          ? 'flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/15 text-[#10B981]'
                          : 'flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/15 text-blue-400'
                      }
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-white">
                        {pillar.name}
                      </h3>
                      <p className="text-sm text-slate-400">{pillar.role}</p>
                    </div>
                  </div>
                  <Badge
                    variant="darkSurface"
                    size="sm"
                    className={
                      isMidnight
                        ? undefined
                        : 'border-blue-500/30 bg-blue-500/15 text-blue-300'
                    }
                  >
                    {pillar.accentLabel}
                  </Badge>
                </div>

                <p className="mt-5 text-sm leading-relaxed text-slate-300">
                  {pillar.summary}
                </p>

                <ul className="mt-6 space-y-3 border-t border-slate-800 pt-5">
                  {pillar.capabilities.map((capability) => (
                    <li
                      key={capability}
                      className="flex items-start gap-2.5 text-sm text-slate-200"
                    >
                      <CheckCircle2
                        className={
                          isMidnight
                            ? 'mt-0.5 h-4 w-4 shrink-0 text-[#10B981]'
                            : 'mt-0.5 h-4 w-4 shrink-0 text-blue-400'
                        }
                        aria-hidden="true"
                      />
                      <span>{capability}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
        </div>

        {/* Supporting AI Document Processing explanation */}
        <div className="mt-8 rounded-2xl border border-slate-800 bg-[#020617]/60 p-6 sm:p-7">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/15 text-blue-400">
                <Cpu className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-white">
                  Supporting Role of AI Document Processing
                </h3>
                <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-300">
                  Before human review or rule-based selection, AI document
                  analysis structures supplier quotation PDFs, checks required
                  line items against tender specifications and flags missing
                  compliance attachments—reducing manual review errors while
                  keeping final award authority deterministic and auditable.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#0F172A]/80 px-4 py-3 text-xs leading-relaxed text-slate-400">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]"
              aria-hidden="true"
            />
            <span>
              Architecture Notice: Midnight zero-knowledge verification, Cardano
              escrow smart contracts and AI document analysis represent the
              planned FairTender system architecture for UniHack 2026 and are
              not connected to live blockchain or AI networks in this frontend
              phase.
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

import { CheckCircle2, ShieldCheck } from 'lucide-react'
import type { Tender } from '../../../types/tender'
import { Badge, Card, CardHeader, CardTitle } from '../../ui'

export interface TenderRequirementsProps {
  tender: Tender
}

export function TenderRequirements({ tender }: TenderRequirementsProps) {
  const req = tender.eligibilityRequirements

  return (
    <div className="space-y-6">
      {/* Requested Products & Technical Specifications */}
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>
            Requested Products &amp; Technical Specifications ({tender.items.length})
          </CardTitle>
        </CardHeader>
        <div className="space-y-4">
          {tender.items.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {idx + 1}. {item.name}
                </h3>
                <Badge variant="emerald" size="sm">
                  {item.quantity} {item.unit}
                </Badge>
              </div>
              <p className="mt-1.5 text-xs text-[#64748B]">{item.description}</p>

              <div className="mt-3 grid gap-3 border-t border-[#E2E8F0] pt-3 text-xs sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <p className="font-semibold text-[#0F172A]">
                    Technical Specifications
                  </p>
                  <p className="mt-0.5 text-[#64748B]">
                    {item.technicalSpecifications}
                  </p>
                </div>
                {item.minimumWarranty && (
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      Minimum Warranty
                    </p>
                    <p className="mt-0.5 text-[#64748B]">
                      {item.minimumWarranty}
                    </p>
                  </div>
                )}
                {item.additionalRequirements && (
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      Additional Requirements
                    </p>
                    <p className="mt-0.5 text-[#64748B]">
                      {item.additionalRequirements}
                    </p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Supplier Eligibility & Evaluation Rules */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card variant="default" padding="md">
          <CardHeader>
            <CardTitle>Supplier Eligibility Requirements</CardTitle>
          </CardHeader>

          <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-[#059669]">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Planned for Midnight privacy-preserving compliance verification.
            </span>
          </div>

          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#64748B]">Business Registration</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {req.verifiedBusinessRegistration ? 'Required' : 'Optional'}
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Minimum Experience</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {req.minimumYearsExperience} years
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Minimum Warranty</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {req.minimumWarrantyYears} years
              </dd>
            </div>
            <div>
              <dt className="text-[#64748B]">Maximum Delivery Window</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {req.maxDeliveryDays} days
              </dd>
            </div>
          </dl>

          {req.requiredCertifications.length > 0 && (
            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">
                Required Certifications
              </p>
              <ul className="mt-2 space-y-1.5">
                {req.requiredCertifications.map((cert) => (
                  <li
                    key={cert}
                    className="flex items-center gap-2 text-xs text-[#64748B]"
                  >
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
                      aria-hidden="true"
                    />
                    <span>{cert}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {req.supportingDocuments.length > 0 && (
            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
              <p className="text-xs font-semibold text-[#0F172A]">
                Supporting Documents
              </p>
              <ul className="mt-2 space-y-1.5">
                {req.supportingDocuments.map((doc) => (
                  <li
                    key={doc}
                    className="flex items-center gap-2 text-xs text-[#64748B]"
                  >
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[#2563EB]"
                      aria-hidden="true"
                    />
                    <span>{doc}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {req.financialEligibilityNote && (
            <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-xs">
              <p className="font-semibold text-[#0F172A]">
                Financial Eligibility Note
              </p>
              <p className="mt-0.5 text-[#64748B]">
                {req.financialEligibilityNote}
              </p>
            </div>
          )}
        </Card>

        <Card variant="default" padding="md">
          <CardHeader>
            <CardTitle>Evaluation Criteria</CardTitle>
          </CardHeader>
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <p className="text-[#64748B]">Primary Selection Method</p>
              <p className="mt-1 text-sm font-bold text-[#059669]">
                {tender.evaluationCriteria.primaryMethod}
              </p>
            </div>

            <div className="space-y-2">
              <p className="flex items-center gap-2 text-[#0F172A]">
                <CheckCircle2
                  className="h-4 w-4 text-[#10B981]"
                  aria-hidden="true"
                />
                <span>
                  Mandatory eligibility gate:{' '}
                  {tender.evaluationCriteria.requireMandatoryEligibility
                    ? 'Enabled'
                    : 'Optional'}
                </span>
              </p>
              <p className="flex items-center gap-2 text-[#0F172A]">
                <CheckCircle2
                  className="h-4 w-4 text-[#10B981]"
                  aria-hidden="true"
                />
                <span>
                  Technical specification compliance:{' '}
                  {tender.evaluationCriteria.requireTechnicalCompliance
                    ? 'Required before price ranking'
                    : 'Advisory'}
                </span>
              </p>
            </div>

            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              {tender.evaluationCriteria.rulesLockedInDemo
                ? 'Published evaluation rules are locked in this frontend demo workflow.'
                : 'Draft tender: evaluation rules can still be updated until published.'}
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}

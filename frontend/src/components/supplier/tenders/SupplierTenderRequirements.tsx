import { CheckCircle2, FileText, Scale, ShieldCheck } from 'lucide-react'
import type { Tender } from '../../../types/tender'
import { Badge, Card, CardHeader, CardTitle } from '../../ui'

export interface SupplierTenderRequirementsProps {
  tender: Tender
  section: 'requirements' | 'eligibility' | 'evaluation' | 'documents'
}

export function SupplierTenderRequirements({
  tender,
  section,
}: SupplierTenderRequirementsProps) {
  const req = tender.eligibilityRequirements

  if (section === 'requirements') {
    return (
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
                <div>
                  <p className="font-semibold text-[#0F172A]">
                    Minimum Warranty
                  </p>
                  <p className="mt-0.5 text-[#64748B]">
                    {item.minimumWarranty || `${req.minimumWarrantyYears} years`}
                  </p>
                </div>
                {item.additionalRequirements && (
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      Additional Notes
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
    )
  }

  if (section === 'eligibility') {
    return (
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Mandatory Supplier Eligibility Criteria</CardTitle>
        </CardHeader>

        <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-[#059669]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            You will declare these credentials during quotation submission.
            Zero-knowledge verification via Midnight will be connected in Phase 7.
          </span>
        </div>

        <dl className="grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <dt className="text-[#64748B]">Business Registration</dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {req.verifiedBusinessRegistration ? 'Required' : 'Optional'}
            </dd>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <dt className="text-[#64748B]">Minimum Experience</dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {req.minimumYearsExperience} years
            </dd>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <dt className="text-[#64748B]">Minimum Warranty</dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {req.minimumWarrantyYears} years
            </dd>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <dt className="text-[#64748B]">Max Delivery Window</dt>
            <dd className="mt-1 font-semibold text-[#0F172A]">
              {req.maxDeliveryDays} days
            </dd>
          </div>
        </dl>

        {req.requiredCertifications.length > 0 && (
          <div className="mt-5 border-t border-[#E2E8F0] pt-4">
            <p className="text-xs font-semibold text-[#0F172A]">
              Required Business Credentials &amp; Certifications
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

        {req.financialEligibilityNote && (
          <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-xs">
            <p className="font-semibold text-[#0F172A]">
              Financial Eligibility Note
            </p>
            <p className="mt-0.5 text-[#64748B]">{req.financialEligibilityNote}</p>
          </div>
        )}
      </Card>
    )
  }

  if (section === 'evaluation') {
    return (
      <Card variant="default" padding="md">
        <CardHeader>
          <CardTitle>Evaluation Rules</CardTitle>
        </CardHeader>
        <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-[#10B981]">
            <Scale className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="text-xs">
            <p className="text-sm font-bold text-[#0F172A]">
              Primary Evaluation Rule: {tender.evaluationCriteria.primaryMethod}
            </p>
            <p className="mt-1 leading-relaxed text-[#64748B]">
              Submissions must satisfy all mandatory eligibility gates (including
              warranty ≥ {req.minimumWarrantyYears} years and delivery ≤{' '}
              {req.maxDeliveryDays} days) and technical specifications before
              being ranked by lowest total quotation price.
            </p>
          </div>
        </div>
      </Card>
    )
  }

  return (
    <Card variant="default" padding="md">
      <CardHeader>
        <CardTitle>Required Supporting Documents</CardTitle>
      </CardHeader>
      {req.supportingDocuments.length === 0 ? (
        <p className="text-xs text-[#64748B]">
          No additional tender-specific attachments were listed by the buyer.
          Include your standard quotation PDF and business registration.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {req.supportingDocuments.map((doc) => (
            <li
              key={doc}
              className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-medium text-[#0F172A]"
            >
              <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              <span>{doc}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
